// Wake-Up Schedule for Windows.
//
// The card, its logic and its settings pages are the Plasma widget's own files (package/), loaded
// unchanged. This program supplies what Plasma would: the saved settings (Settings.h), a tray icon, a
// window for the card and one for the taskbar text (windows/qml/App.qml), and the few system calls QML
// can't make (Host.h). Folder layout, the same in the repo and in the installed app:
//   package/            the widget (metadata.json, contents/code, contents/ui, contents/config, fonts)
//   windows/qml/        the Windows app's own QML
//   windows/stand-ins/  small stand-ins for the KDE parts the shared settings pages use
//   windows/config/     settings only the Windows app has (same format as main.xml)
#include "FormData.h"
#include "Host.h"
#include "Settings.h"

#include <QApplication>
#include <QCommandLineParser>
#include <QDateTime>
#include <QDir>
#include <QFile>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLocalServer>
#include <QLocalSocket>
#include <QLockFile>
#include <QCryptographicHash>
#include <QThread>
#include <QMessageBox>
#include <QMutex>
#include <QFileInfo>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQmlError>
#include <QStandardPaths>
#include <QTimer>
#include <QUrl>

#ifdef Q_OS_WIN
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

namespace {

QFile *logFile = nullptr;
QMutex logLock;
QtMessageHandler previousHandler = nullptr;

// Everything Qt and the QML say goes to a small log file too, so a problem on someone's PC can be read
// afterwards (Settings > Windows shows where it is).
void writeLog(QtMsgType type, const QMessageLogContext &context, const QString &message)
{
    {
        QMutexLocker lock(&logLock);
        if (logFile && logFile->isOpen()) {
            static const char *kinds[] = {"debug", "warning", "critical", "fatal", "info"};
            const QString line = QStringLiteral("%1 %2: %3\n")
                                     .arg(QDateTime::currentDateTime().toString(Qt::ISODate),
                                          QString::fromLatin1(type <= QtInfoMsg ? kinds[type] : "?"), message);
            logFile->write(line.toUtf8());
            logFile->flush();
        }
    }
    if (previousHandler)
        previousHandler(type, context, message);
}

void openLog(const QString &path)
{
    QDir().mkpath(QFileInfo(path).absolutePath());
    // Kept small: started afresh once it passes half a megabyte.
    const bool fresh = QFileInfo(path).size() > 512 * 1024;
    logFile = new QFile(path);
    if (logFile->open(fresh ? (QIODevice::WriteOnly | QIODevice::Truncate) : (QIODevice::WriteOnly | QIODevice::Append)))
        previousHandler = qInstallMessageHandler(writeLog);
}

QString readVersion(const QString &metadataPath)
{
    QFile file(metadataPath);
    if (!file.open(QIODevice::ReadOnly))
        return QString();
    return QJsonDocument::fromJson(file.readAll()).object().value(QStringLiteral("KPlugin")).toObject()
        .value(QStringLiteral("Version")).toString();
}

// The running copy listens under a name made from its settings folder (so a test copy with its own --data
// never meets the real one): starting it again opens the card of the copy that's running.
QString instanceName(const QString &dataFolder)
{
    const QByteArray key = QCryptographicHash::hash(QDir::cleanPath(dataFolder).toLower().toUtf8(), QCryptographicHash::Sha1).toHex().left(16);
    return QStringLiteral("WakeUpSchedule-") + QString::fromLatin1(key);
}

} // namespace

int main(int argc, char *argv[])
{
    QApplication::setApplicationName(QStringLiteral("Wake-Up Schedule"));
    QApplication::setOrganizationName(QString());
    QApplication app(argc, argv);
    app.setQuitOnLastWindowClosed(false);

    QCommandLineParser options;
    options.setApplicationDescription(QStringLiteral("Wake-Up Schedule: works back from an event time."));
    options.addHelpOption();
    const QCommandLineOption background(QStringLiteral("background"), QStringLiteral("Start in the tray, without opening the card."));
    const QCommandLineOption settingsPage(QStringLiteral("settings"), QStringLiteral("Open the settings window."));
    const QCommandLineOption selftest(QStringLiteral("selftest"), QStringLiteral("Open every window, save pictures of them in <folder>, check them, and quit."), QStringLiteral("folder"));
    const QCommandLineOption dataFolder(QStringLiteral("data"), QStringLiteral("Keep settings, cache and log in <folder> instead of the usual places (for tests)."), QStringLiteral("folder"));
    options.addOptions({background, settingsPage, selftest, dataFolder});
    options.process(app);

    const bool testing = options.isSet(selftest);
    const QString selftestFolder = testing ? QDir(options.value(selftest)).absolutePath() : QString();

    // The folder holding package/ and windows/: next to the program, or WAKEUP_ROOT (a clone of the repo).
    const QDir root(qEnvironmentVariable("WAKEUP_ROOT", QCoreApplication::applicationDirPath()));
    const QString data = options.isSet(dataFolder) ? QDir(options.value(dataFolder)).absolutePath()
                                                   : QStandardPaths::writableLocation(QStandardPaths::AppDataLocation);
    QDir().mkpath(data);

    // One copy per settings folder. The lock is taken before anything loads, so a copy started while another
    // is still starting (at sign-in, say) can't slip in beside it. Started again: hand over to the running
    // copy, which opens its card, and stop. Never stale by age: only a lock whose program has gone is.
    QLockFile running(QDir(data).filePath(QStringLiteral("running.lock")));
    running.setStaleLockTime(0);
    if (!running.tryLock(200)) {
#ifdef Q_OS_WIN
        // The running copy may bring its card to the front: Windows lets only the program just started do that.
        AllowSetForegroundWindow(ASFW_ANY);
#endif
        const QByteArray what = options.isSet(settingsPage) ? "settings\n" : options.isSet(background) ? "background\n" : "open\n";
        // It may still be starting: keep trying for a few seconds.
        for (int tries = 0; tries < 20; ++tries) {
            QLocalSocket other;
            other.connectToServer(instanceName(data));
            if (other.waitForConnected(500)) {
                other.write(what);
                other.waitForBytesWritten(1000);
                return 0;
            }
            QThread::msleep(250);
        }
        return 0;
    }
    const QString cache = options.isSet(dataFolder) ? QDir(data).filePath(QStringLiteral("cache"))
                                                    : QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation);
    const QString logPath = QDir(cache).filePath(QStringLiteral("wakeup.log"));
    openLog(logPath);

    const QString version = readVersion(root.filePath(QStringLiteral("package/metadata.json")));
    QApplication::setApplicationVersion(version);
    qInfo().noquote() << "Wake-Up Schedule" << version << "starting from" << QDir::toNativeSeparators(root.absolutePath());

    Settings settings({root.filePath(QStringLiteral("package/contents/config/main.xml")),
                       root.filePath(QStringLiteral("windows/config/windows.xml"))},
                      QDir(data).filePath(QStringLiteral("settings.ini")));
    for (const QString &problem : settings.problems())
        qWarning().noquote() << "settings:" << problem;
    Host host(version, data, cache, logPath, options.isSet(background), selftestFolder);

    // Stand-ins for the KDE parts the shared settings pages import (see windows/stand-ins/README.md).
    const auto standIn = [&root](const char *file) {
        return QUrl::fromLocalFile(root.filePath(QStringLiteral("windows/stand-ins/") + QLatin1String(file)));
    };
    qmlRegisterUncreatableType<FormData>("org.kde.kirigami", 2, 0, "FormData", QStringLiteral("FormData is only attached"));
    qmlRegisterType(standIn("FormLayout.qml"), "org.kde.kirigami", 2, 0, "FormLayout");
    qmlRegisterType(standIn("Separator.qml"), "org.kde.kirigami", 2, 0, "Separator");
    qmlRegisterSingletonType(standIn("Units.qml"), "org.kde.kirigami", 2, 0, "Units");
    qmlRegisterSingletonType(standIn("Theme.qml"), "org.kde.kirigami", 2, 0, "Theme");
    qmlRegisterType(standIn("SimpleKCM.qml"), "org.kde.kcmutils", 1, 0, "SimpleKCM");
    qmlRegisterSingletonType(standIn("Plasmoid.qml"), "org.kde.plasma.plasmoid", 2, 0, "Plasmoid");

    QQmlApplicationEngine engine;
    QStringList warnings;
    QObject::connect(&engine, &QQmlEngine::warnings, &engine, [&warnings](const QList<QQmlError> &list) {
        for (const QQmlError &e : list)
            warnings << e.toString();
    });
    engine.rootContext()->setContextProperty(QStringLiteral("host"), &host);
    engine.rootContext()->setContextProperty(QStringLiteral("appSettings"), &settings);
    engine.load(QUrl::fromLocalFile(root.filePath(QStringLiteral("windows/qml/App.qml"))));
    if (engine.rootObjects().isEmpty()) {
        const QString why = warnings.join(QLatin1Char('\n'));
        qCritical().noquote() << "couldn't start:" << why;
        if (!testing)
            QMessageBox::critical(nullptr, QStringLiteral("Wake-Up Schedule"),
                                  QStringLiteral("Wake-Up Schedule couldn't start.\n\nWhat went wrong is in %1").arg(QDir::toNativeSeparators(logPath)));
        return 1;
    }

    if (testing) {
        // App.qml runs the checks and quits; this is only a backstop if something hangs.
        QTimer::singleShot(120000, &app, []() { qCritical("selftest: timed out"); QCoreApplication::exit(3); });
        const int code = app.exec();
        settings.sync();
        for (const QString &w : warnings)
            qWarning().noquote() << "QML:" << w;
        // A QML warning fails the test, as it does for the Plasma widget's own tests.
        return code ? code : (warnings.isEmpty() ? 0 : 2);
    }

    QLocalServer server;
    QLocalServer::removeServer(instanceName(data));
    server.setSocketOptions(QLocalServer::UserAccessOption);
    if (server.listen(instanceName(data))) {
        QObject::connect(&server, &QLocalServer::newConnection, &host, [&server, &host]() {
            while (QLocalSocket *client = server.nextPendingConnection()) {
                QObject::connect(client, &QLocalSocket::readyRead, client, [client, &host]() {
                    const QString what = QString::fromUtf8(client->readLine()).trimmed();
                    if (what != QLatin1String("background"))
                        host.requestOpen(what);
                    client->disconnectFromServer();
                });
                QObject::connect(client, &QLocalSocket::disconnected, client, &QObject::deleteLater);
            }
        });
    }
    if (options.isSet(settingsPage))
        QTimer::singleShot(0, &host, [&host]() { host.requestOpen(QStringLiteral("settings")); });

    QObject::connect(&app, &QCoreApplication::aboutToQuit, &settings, &Settings::sync);
    return app.exec();
}

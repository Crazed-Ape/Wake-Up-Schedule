#include "Host.h"
#include "FormData.h"

#include <QCoreApplication>
#include <QCryptographicHash>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QMetaProperty>
#include <QNetworkReply>
#include <QProcess>
#include <QQuickWindow>
#include <QSaveFile>
#include <QStandardPaths>
#include <QTemporaryDir>
#include <QTimer>

Host::Host(const QString &version, const QString &dataFolder, const QString &cacheFolder, const QString &logPath,
           bool background, const QString &selftestFolder, QObject *parent)
    : QObject(parent)
    , m_version(version)
    , m_dataFolder(dataFolder)
    , m_cacheFolder(cacheFolder)
    , m_logPath(logPath)
    , m_selftestFolder(selftestFolder)
    , m_background(background)
{
}

QUrl Host::logFolderUrl() const
{
    return QUrl::fromLocalFile(QFileInfo(m_logPath).absolutePath());
}

// Only plain names inside the cache folder: no paths, so QML can't reach anything else.
static bool plainName(const QString &name)
{
    return !name.isEmpty() && !name.contains(QLatin1Char('/')) && !name.contains(QLatin1Char('\\'))
           && !name.startsWith(QLatin1Char('.'));
}

QString Host::readCache(const QString &name) const
{
    if (!plainName(name))
        return QString();
    QFile file(QDir(m_cacheFolder).filePath(name));
    if (!file.open(QIODevice::ReadOnly))
        return QString();
    return QString::fromUtf8(file.readAll());
}

bool Host::writeCache(const QString &name, const QString &text) const
{
    if (!plainName(name) || !QDir().mkpath(m_cacheFolder))
        return false;
    // Written to a temporary file first, so a crash never leaves half a calendar behind.
    QSaveFile file(QDir(m_cacheFolder).filePath(name));
    if (!file.open(QIODevice::WriteOnly))
        return false;
    file.write(text.toUtf8());
    return file.commit();
}

QString Host::picturesFolder() const
{
    const QString folder = QStandardPaths::writableLocation(QStandardPaths::PicturesLocation);
    QDir().mkpath(folder);
    return folder;
}

QVariantMap Host::formData(QObject *item) const
{
    QVariantMap out{{QStringLiteral("label"), QString()}, {QStringLiteral("isSection"), false}};
    if (!item)
        return out;
    if (auto *data = qobject_cast<FormDataAttached *>(qmlAttachedPropertiesObject<FormData>(item, false))) {
        out[QStringLiteral("label")] = data->label();
        out[QStringLiteral("isSection")] = data->isSection();
    }
    return out;
}

QStringList Host::configNames(QObject *page) const
{
    QStringList names;
    if (!page)
        return names;
    const QMetaObject *meta = page->metaObject();
    for (int i = 0; i < meta->propertyCount(); ++i) {
        const QString name = QString::fromLatin1(meta->property(i).name());
        if (name.startsWith(QLatin1String("cfg_")) && !name.endsWith(QLatin1String("Default")))
            names << name.mid(4);
    }
    return names;
}

void Host::downloadInstaller(const QString &url, const QString &sha256)
{
    if (m_reply)
        return;
    const QUrl source(url);
    // Updates only ever come from the project's own GitHub releases, over HTTPS.
    if (source.scheme() != QLatin1String("https") || source.host() != QLatin1String("github.com")
        || !source.path().startsWith(QLatin1String("/Crazed-Ape/Wake-Up-Schedule/releases/"))) {
        emit installerFailed(QStringLiteral("That isn't the project's download address."));
        return;
    }
    const QString expected = sha256.trimmed().toLower();
    QNetworkRequest request(source);
    request.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);
    request.setTransferTimeout(120000);
    m_reply = m_net.get(request);
    emit downloadingChanged();
    connect(m_reply, &QNetworkReply::finished, this, [this, expected]() {
        QNetworkReply *reply = m_reply;
        reply->deleteLater();
        m_reply = nullptr;
        emit downloadingChanged();
        if (reply->error() != QNetworkReply::NoError) {
            emit installerFailed(reply->error() == QNetworkReply::ContentNotFoundError
                                     ? QStringLiteral("No installer on the releases page yet.")
                                     : reply->errorString());
            return;
        }
        const QByteArray data = reply->readAll();
        // An installer is a Windows program: it starts with "MZ". Anything else (a web page) isn't run.
        if (data.size() < 100000 || !data.startsWith("MZ")) {
            emit installerFailed(QStringLiteral("The download wasn't an installer."));
            return;
        }
        // The same file GitHub says the release holds, whole and unchanged.
        if (!expected.isEmpty()
            && QString::fromLatin1(QCryptographicHash::hash(data, QCryptographicHash::Sha256).toHex()) != expected) {
            emit installerFailed(QStringLiteral("The download didn't match the release's checksum."));
            return;
        }
        const QString folder = QStandardPaths::writableLocation(QStandardPaths::TempLocation);
        const QString path = QDir(folder).filePath(QStringLiteral("WakeUpSchedule-Setup.exe"));
        QSaveFile file(path);
        if (!file.open(QIODevice::WriteOnly) || file.write(data) != data.size() || !file.commit()) {
            emit installerFailed(QStringLiteral("Couldn't save the installer to ") + QDir::toNativeSeparators(folder));
            return;
        }
        // Quiet install over this copy; the installer closes this app and starts the new one.
        const QStringList args{QStringLiteral("/SILENT"), QStringLiteral("/SUPPRESSMSGBOXES"), QStringLiteral("/NORESTART")};
        if (!QProcess::startDetached(path, args)) {
            emit installerFailed(QStringLiteral("Couldn't start the installer."));
            return;
        }
        QTimer::singleShot(300, qApp, &QCoreApplication::quit);
    });
}

bool Host::saveWindowPicture(QWindow *window, const QString &name) const
{
    auto *quick = qobject_cast<QQuickWindow *>(window);
    if (!quick || m_selftestFolder.isEmpty() || !plainName(name))
        return false;
    const QImage picture = quick->grabWindow();
    return !picture.isNull() && picture.save(QDir(m_selftestFolder).filePath(name + QStringLiteral(".png")));
}

void Host::quit(int code)
{
    QCoreApplication::exit(code);
}

void Host::requestOpen(const QString &what)
{
    if (what == QLatin1String("settings"))
        emit settingsRequested();
    else
        emit openRequested();
}

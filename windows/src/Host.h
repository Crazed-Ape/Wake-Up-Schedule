#pragma once

#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QObject>
#include <QPointer>
#include <QString>
#include <QUrl>
#include <QVariantMap>

class QWindow;

// What the Windows app's QML needs from the system that QML can't do by itself: where the taskbar is,
// whether a full-screen app is in front, starting with Windows, files in the app's own folders, and
// downloading and running a new installer. The Windows-only parts are in taskbar_win.cpp; elsewhere
// (the Linux build used for tests) they have simple stand-ins, so the same QML runs everywhere.
class Host : public QObject
{
    Q_OBJECT
    Q_PROPERTY(QString version READ version CONSTANT)
    Q_PROPERTY(bool onWindows READ onWindows CONSTANT)
    Q_PROPERTY(QString dataFolder READ dataFolder CONSTANT)
    Q_PROPERTY(QString logPath READ logPath CONSTANT)
    Q_PROPERTY(QUrl logFolderUrl READ logFolderUrl CONSTANT)
    Q_PROPERTY(bool startWithWindows READ startWithWindows WRITE setStartWithWindows NOTIFY startWithWindowsChanged)
    Q_PROPERTY(bool background READ background CONSTANT)
    Q_PROPERTY(QString selftestFolder READ selftestFolder CONSTANT)
    Q_PROPERTY(bool downloading READ downloading NOTIFY downloadingChanged)

public:
    Host(const QString &version, const QString &dataFolder, const QString &cacheFolder, const QString &logPath,
         bool background, const QString &selftestFolder, QObject *parent = nullptr);

    QString version() const { return m_version; }
    bool onWindows() const;
    QString dataFolder() const { return m_dataFolder; }
    QString logPath() const { return m_logPath; }
    QUrl logFolderUrl() const;
    bool background() const { return m_background; }
    QString selftestFolder() const { return m_selftestFolder; }
    bool downloading() const { return m_reply; }

    bool startWithWindows() const;
    void setStartWithWindows(bool on);

    // Where the taskbar is, in the same units as window positions:
    // { found, edge ("bottom", "top", "left", "right"), x, y, width, height, autoHidden,
    //   trayX, trayY, trayWidth, trayHeight, trayFound, scale, areaX, areaY, areaWidth, areaHeight }.
    // The tray rectangle is the notification area; the area is the screen's room left for windows.
    Q_INVOKABLE QVariantMap taskbar() const;
    // True when Windows draws the taskbar light (Settings > Personalization > Colors > Windows mode).
    Q_INVOKABLE bool taskbarIsLight() const;
    // True while a full-screen app, game or presentation is in front: the taskbar text hides then.
    Q_INVOKABLE bool fullScreenAppInFront() const;
    // Puts a window back on top of the taskbar (which comes to the front whenever it's clicked).
    Q_INVOKABLE void keepOnTop(QWindow *window) const;
    // Makes a window the foreground window (Windows only lets a program do that when it was just used, or
    // when the copy that was just started hands over: see main.cpp).
    Q_INVOKABLE void bringToFront(QWindow *window) const;
    // Starts watching for the taskbar coming to the front, so the taskbar text can be raised again at once.
    Q_INVOKABLE void watchTaskbar(QWindow *window);

    // Text files in the app's cache folder (the last good calendar download).
    Q_INVOKABLE QString readCache(const QString &name) const;
    Q_INVOKABLE bool writeCache(const QString &name, const QString &text) const;
    Q_INVOKABLE QString picturesFolder() const;

    // The settings pages shared with Plasma: a row's Kirigami.FormData, and a page's cfg_ properties.
    Q_INVOKABLE QVariantMap formData(QObject *item) const;
    Q_INVOKABLE QStringList configNames(QObject *page) const;

    // Updating: download the installer to a temporary file, check it, then run it quietly and quit.
    // sha256: the hex digest GitHub lists for the file; when given, a download that doesn't match isn't run.
    Q_INVOKABLE void downloadInstaller(const QString &url, const QString &sha256 = QString());
    Q_INVOKABLE void quit(int code = 0);
    // For --selftest: saves a picture of a window as <name>.png in the self-test folder.
    Q_INVOKABLE bool saveWindowPicture(QWindow *window, const QString &name) const;

    // Called by the single-instance check when the app is started again.
    void requestOpen(const QString &what);

signals:
    void startWithWindowsChanged();
    void downloadingChanged();
    void installerFailed(const QString &why);
    void openRequested();
    void settingsRequested();
    void taskbarRaised();   // the taskbar came to the front (see watchTaskbar)

private:
    QString m_version, m_dataFolder, m_cacheFolder, m_logPath, m_selftestFolder;
    bool m_background = false;
    QNetworkAccessManager m_net;
    QPointer<QNetworkReply> m_reply;
};

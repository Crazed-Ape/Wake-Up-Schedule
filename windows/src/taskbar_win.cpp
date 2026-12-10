// The Windows-only half of Host: the taskbar, full-screen apps, and starting with Windows.
//
// Windows has no supported way to put text in the taskbar, so the taskbar text is a small borderless
// window kept on top of the taskbar, just left of the notification area (or above it, on a taskbar at the
// side of the screen). This file finds where that is, and raises the window again whenever the taskbar
// comes to the front. If a Windows update changes the taskbar so this stops working, the tray icon and
// the card carry on as before, and Settings > Windows switches the taskbar text off.
#include "Host.h"

#include <QCoreApplication>
#include <QDir>
#include <QGuiApplication>
#include <QHash>
#include <QPointer>
#include <QScreen>
#include <QSettings>
#include <QWindow>

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>

namespace {

const char *runKey = "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const char *runName = "Wake-Up Schedule";

QString startCommand()
{
    return QStringLiteral("\"%1\" --background").arg(QDir::toNativeSeparators(QCoreApplication::applicationFilePath()));
}

// Qt places windows in device-independent pixels; Windows reports the taskbar in physical ones. Each
// screen keeps its top-left corner in both, and is scaled from there.
QScreen *screenAtNative(const QPoint &p)
{
    for (QScreen *screen : QGuiApplication::screens()) {
        const QRect g = screen->geometry();
        const QRect native(g.topLeft(), g.size() * screen->devicePixelRatio());
        if (native.contains(p))
            return screen;
    }
    return QGuiApplication::primaryScreen();
}

QRectF toLogical(const RECT &r, QScreen *screen)
{
    const qreal scale = screen ? screen->devicePixelRatio() : 1.0;
    const QPointF origin = screen ? QPointF(screen->geometry().topLeft()) : QPointF();
    const QPointF topLeft = origin + (QPointF(r.left, r.top) - origin) / scale;
    return QRectF(topLeft, QSizeF(r.right - r.left, r.bottom - r.top) / scale);
}

// Raising the taskbar text again the moment the taskbar comes to the front.
QPointer<Host> watchingHost;
HWINEVENTHOOK foregroundHook = nullptr;

void CALLBACK onForeground(HWINEVENTHOOK, DWORD, HWND hwnd, LONG, LONG, DWORD, DWORD)
{
    if (!watchingHost || !hwnd)
        return;
    wchar_t name[64] = {};
    GetClassNameW(hwnd, name, 63);
    if (wcscmp(name, L"Shell_TrayWnd") == 0 || wcscmp(name, L"Shell_SecondaryTrayWnd") == 0)
        emit watchingHost->taskbarRaised();
}

} // namespace

bool Host::onWindows() const
{
    return true;
}

// Windows' own on/off switch for startup apps (Settings > Apps > Startup, Task Manager) is kept apart from the
// Run entry: a value here whose first byte is odd means the user switched it off there.
static const char *approvedKey = "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";

bool Host::startWithWindows() const
{
    QSettings run(QString::fromLatin1(runKey), QSettings::NativeFormat);
    if (!run.contains(QString::fromLatin1(runName)))
        return false;
    QSettings approved(QString::fromLatin1(approvedKey), QSettings::NativeFormat);
    const QByteArray state = approved.value(QString::fromLatin1(runName)).toByteArray();
    return state.isEmpty() || (state.at(0) & 1) == 0;
}

void Host::setStartWithWindows(bool on)
{
    QSettings run(QString::fromLatin1(runKey), QSettings::NativeFormat);
    if (on)
        run.setValue(QString::fromLatin1(runName), startCommand());
    else
        run.remove(QString::fromLatin1(runName));
    run.sync();
    // Ticking it here also undoes a "switched off" from Windows' own startup list.
    QSettings approved(QString::fromLatin1(approvedKey), QSettings::NativeFormat);
    approved.remove(QString::fromLatin1(runName));
    approved.sync();
    emit startWithWindowsChanged();
}

QVariantMap Host::taskbar() const
{
    QVariantMap out{{QStringLiteral("found"), false}};
    HWND bar = FindWindowW(L"Shell_TrayWnd", nullptr);
    if (!bar)
        return out;
    APPBARDATA data{};
    data.cbSize = sizeof(data);
    data.hWnd = bar;
    if (!SHAppBarMessage(ABM_GETTASKBARPOS, &data))
        return out;
    const UINT state = UINT(SHAppBarMessage(ABM_GETSTATE, &data));

    // Where the taskbar really is right now: an auto-hidden one slides almost entirely off the screen.
    RECT shown{};
    GetWindowRect(bar, &shown);
    QScreen *screen = screenAtNative(QPoint((data.rc.left + data.rc.right) / 2, (data.rc.top + data.rc.bottom) / 2));
    const QRect screenNative(screen->geometry().topLeft(), screen->geometry().size() * screen->devicePixelRatio());
    const QRect barNative(QPoint(shown.left, shown.top), QPoint(shown.right - 1, shown.bottom - 1));
    const QRect onScreen = barNative.intersected(screenNative);
    const bool autoHidden = (state & ABS_AUTOHIDE)
                            && (onScreen.width() < barNative.width() / 2 || onScreen.height() < barNative.height() / 2);

    // The notification area (clock and tray icons). Windows 11 still keeps this window, drawn over by its
    // new taskbar; if it's ever missing, empty or not on the taskbar, a quarter of the taskbar's length is
    // kept clear for it instead.
    RECT tray{};
    HWND notify = FindWindowExW(bar, nullptr, L"TrayNotifyWnd", nullptr);
    const bool horizontal = data.uEdge == ABE_BOTTOM || data.uEdge == ABE_TOP;
    const bool trayOnBar = notify && GetWindowRect(notify, &tray) && tray.right > tray.left && tray.bottom > tray.top
                           && tray.left >= shown.left && tray.right <= shown.right
                           && tray.top >= shown.top && tray.bottom <= shown.bottom;
    if (!trayOnBar) {
        tray = shown;
        if (horizontal)
            tray.left = shown.right - (shown.right - shown.left) / 4;
        else
            tray.top = shown.bottom - (shown.bottom - shown.top) / 4;
    }

    const QRectF barRect = toLogical(shown, screen);
    const QRectF trayRect = toLogical(tray, screen);
    static const char *edges[] = {"left", "top", "right", "bottom"};
    out[QStringLiteral("found")] = true;
    out[QStringLiteral("edge")] = QString::fromLatin1(data.uEdge <= ABE_BOTTOM ? edges[data.uEdge] : "bottom");
    out[QStringLiteral("x")] = barRect.x();
    out[QStringLiteral("y")] = barRect.y();
    out[QStringLiteral("width")] = barRect.width();
    out[QStringLiteral("height")] = barRect.height();
    out[QStringLiteral("autoHidden")] = autoHidden;
    out[QStringLiteral("trayX")] = trayRect.x();
    out[QStringLiteral("trayY")] = trayRect.y();
    out[QStringLiteral("trayWidth")] = trayRect.width();
    out[QStringLiteral("trayHeight")] = trayRect.height();
    out[QStringLiteral("trayFound")] = trayOnBar;
    out[QStringLiteral("scale")] = screen->devicePixelRatio();
    const QRect area = screen->availableGeometry();
    out[QStringLiteral("areaX")] = area.x();
    out[QStringLiteral("areaY")] = area.y();
    out[QStringLiteral("areaWidth")] = area.width();
    out[QStringLiteral("areaHeight")] = area.height();
    return out;
}

bool Host::taskbarIsLight() const
{
    QSettings theme(QStringLiteral("HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
                    QSettings::NativeFormat);
    return theme.value(QStringLiteral("SystemUsesLightTheme"), 0).toInt() == 1;
}

bool Host::fullScreenAppInFront() const
{
    QUERY_USER_NOTIFICATION_STATE state{};
    if (SUCCEEDED(SHQueryUserNotificationState(&state))
        && (state == QUNS_BUSY || state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE))
        return true;
    // Some full-screen windows don't say so: one that covers its whole screen counts too.
    HWND front = GetForegroundWindow();
    if (!front || front == GetDesktopWindow() || front == GetShellWindow())
        return false;
    wchar_t name[64] = {};
    GetClassNameW(front, name, 63);
    if (wcscmp(name, L"WorkerW") == 0 || wcscmp(name, L"Progman") == 0 || wcscmp(name, L"Shell_TrayWnd") == 0)
        return false;
    if (IsZoomed(front))   // maximized, not full screen: the taskbar still shows beside it
        return false;
    RECT window{};
    MONITORINFO monitor{};
    monitor.cbSize = sizeof(monitor);
    if (!GetWindowRect(front, &window) || !GetMonitorInfoW(MonitorFromWindow(front, MONITOR_DEFAULTTONEAREST), &monitor))
        return false;
    return window.left <= monitor.rcMonitor.left && window.top <= monitor.rcMonitor.top
           && window.right >= monitor.rcMonitor.right && window.bottom >= monitor.rcMonitor.bottom;
}

void Host::keepOnTop(QWindow *window) const
{
    if (!window || !window->isVisible())
        return;
    SetWindowPos(HWND(window->winId()), HWND_TOPMOST, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
}

void Host::bringToFront(QWindow *window) const
{
    if (window && window->isVisible())
        SetForegroundWindow(HWND(window->winId()));
}

void Host::watchTaskbar(QWindow *window)
{
    Q_UNUSED(window);
    watchingHost = this;
    if (!foregroundHook)
        foregroundHook = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, nullptr, onForeground, 0, 0,
                                         WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
}

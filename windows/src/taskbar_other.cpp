// Stand-ins for the Windows-only half of Host (taskbar_win.cpp), for the build used to test the app on
// Linux. They pretend there is a 48-pixel taskbar along the bottom of the primary screen, with its
// notification area at the right, so the taskbar text can be placed and checked the same way.
#include "Host.h"

#include <QGuiApplication>
#include <QScreen>
#include <QWindow>

static bool startsWithSystem = false;

bool Host::onWindows() const
{
    return false;
}

bool Host::startWithWindows() const
{
    return startsWithSystem;
}

void Host::setStartWithWindows(bool on)
{
    startsWithSystem = on;
    emit startWithWindowsChanged();
}

QVariantMap Host::taskbar() const
{
    QScreen *screen = QGuiApplication::primaryScreen();
    const QRect g = screen ? screen->geometry() : QRect(0, 0, 1280, 800);
    const int thickness = 48, tray = 220;
    return {{QStringLiteral("found"), true}, {QStringLiteral("edge"), QStringLiteral("bottom")},
            {QStringLiteral("x"), g.x()}, {QStringLiteral("y"), g.bottom() + 1 - thickness},
            {QStringLiteral("width"), g.width()}, {QStringLiteral("height"), thickness},
            {QStringLiteral("autoHidden"), false},
            {QStringLiteral("trayX"), g.right() + 1 - tray}, {QStringLiteral("trayY"), g.bottom() + 1 - thickness},
            {QStringLiteral("trayWidth"), tray}, {QStringLiteral("trayHeight"), thickness},
            {QStringLiteral("trayFound"), true}, {QStringLiteral("scale"), 1.0},
            {QStringLiteral("areaX"), g.x()}, {QStringLiteral("areaY"), g.y()},
            {QStringLiteral("areaWidth"), g.width()}, {QStringLiteral("areaHeight"), g.height() - thickness}};
}

// WAKEUP_LIGHT_TASKBAR=1 pretends the taskbar is light, to check the pill behind the text.
bool Host::taskbarIsLight() const
{
    return qEnvironmentVariableIntValue("WAKEUP_LIGHT_TASKBAR") == 1;
}

bool Host::fullScreenAppInFront() const
{
    return false;
}

void Host::keepOnTop(QWindow *) const {}

void Host::bringToFront(QWindow *window) const
{
    if (window)
        window->requestActivate();
}

void Host::watchTaskbar(QWindow *) {}

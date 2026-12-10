# Stand-ins for KDE parts

The settings pages in `package/contents/ui/config/` are written for Plasma, with Kirigami's form layout and
KCMUtils' page. The Windows app doesn't ship KDE, so it registers these small files under the same names
(`org.kde.kirigami`, `org.kde.kcmutils`, `org.kde.plasma.plasmoid`, in `windows/src/main.cpp`) and the pages
load as they are. Kirigami's `FormData` is the one piece that needs C++ (attached properties):
`windows/src/FormData.h`.

Only what the pages use is here. A page that starts using more of Kirigami needs it added here too;
`--selftest` fails on any QML warning, so a missing piece shows up in the Windows build's check.

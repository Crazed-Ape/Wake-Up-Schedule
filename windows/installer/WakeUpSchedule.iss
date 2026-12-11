; The Windows installer, built with Inno Setup 6 by .github/workflows/windows.yml.
;
; One double-click installs it: no administrator rights and no questions. It goes in the user's own
; programs folder, adds a Start menu entry, starts with Windows (on the first install only, so turning that
; off in Settings sticks), and opens the card when it's done. Running it again over an installed copy
; updates it in place and keeps every setting; the app's own "Update now" runs it with /SILENT.
; Build:  iscc /DAppVersion=1.10.0 /DSourceDir=<the deployed program folder> windows\installer\WakeUpSchedule.iss

#define AppName "Wake-Up Schedule"
#define AppExe "WakeUpSchedule.exe"
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist"
#endif

[Setup]
AppId={{8C5D1E2A-7F43-4B9E-A6C1-3D2F9E8B7A10}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisherURL=https://github.com/Crazed-Ape/Wake-Up-Schedule
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\{#AppName}
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
DisableWelcomePage=yes
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableFinishedPage=yes
; Windows 10 version 1809 or later, the oldest Qt 6 supports.
MinVersion=10.0.17763
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; A running copy is closed for the update, then started again by [Run] below.
CloseApplications=force
RestartApplications=no
SetupIconFile=..\icons\app.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
OutputDir=..\..\out
OutputBaseFilename=WakeUpSchedule-Setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; Files a newer version no longer ships would otherwise stay behind: the widget's files, and Qt's
; (windeployqt's folders and libraries), which change with every Qt version.
Type: filesandordirs; Name: "{app}\package"
Type: filesandordirs; Name: "{app}\windows"
Type: filesandordirs; Name: "{app}\qml"
Type: filesandordirs; Name: "{app}\platforms"
Type: filesandordirs; Name: "{app}\styles"
Type: filesandordirs; Name: "{app}\imageformats"
Type: filesandordirs; Name: "{app}\iconengines"
Type: filesandordirs; Name: "{app}\tls"
Type: filesandordirs; Name: "{app}\generic"
Type: filesandordirs; Name: "{app}\networkinformation"
Type: filesandordirs; Name: "{app}\translations"
Type: files; Name: "{app}\*.dll"

[Icons]
Name: "{userprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"; Comment: "When to sleep, and each step of the morning"

[Registry]
; Start with Windows, in the tray. Only on the first install: an update keeps the user's choice.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "{#AppName}"; ValueData: """{app}\{#AppExe}"" --background"; Flags: uninsdeletevalue; Check: not IsUpdate

[Run]
Filename: "{app}\{#AppExe}"; Flags: nowait

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/im {#AppExe} /f"; Flags: runhidden; RunOnceId: "StopApp"

[Code]
var
  WasInstalled: Boolean;

// Read before anything is installed: is this an update over an installed copy?
function InitializeSetup(): Boolean;
begin
  WasInstalled := RegKeyExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8C5D1E2A-7F43-4B9E-A6C1-3D2F9E8B7A10}_is1');
  Result := True;
end;

function IsUpdate(): Boolean;
begin
  Result := WasInstalled;
end;

// Uninstalling always removes the startup entry, whoever made it (the first install, or the app's own
// Settings > Windows), and Windows' own on/off note for it.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', '{#AppName}');
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', '{#AppName}');
  end;
end;

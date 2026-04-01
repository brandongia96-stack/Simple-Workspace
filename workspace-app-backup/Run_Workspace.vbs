Set WshShell = CreateObject("WScript.Shell")

' Chạy ứng dụng Desktop Offline (Electron)
' Electron sẽ tự khởi động server API ngầm và mở giao diện ứng dụng
appDir = WshShell.CurrentDirectory
WshShell.Run "cmd.exe /c cd /d """ & appDir & """ && npm run start-desktop", 0, False

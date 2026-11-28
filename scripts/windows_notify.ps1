param(
    [string]$Title = "Aura Vault • Recordatorio de Actualización",
    [string]$Message = "Hoy es día 15 [o fin de mes]: Recuerda actualizar tus cuentas bancarias, extractos e inversiones."
)

try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = "WindowsRuntime"] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = "WindowsRuntime"] | Out-Null

    $safeTitle = [System.Security.SecurityElement]::Escape($Title)
    $safeMsg = [System.Security.SecurityElement]::Escape($Message)

    $xmlString = @"
<toast>
    <visual>
        <binding template="ToastGeneric">
            <text>$safeTitle</text>
            <text>$safeMsg</text>
        </binding>
    </visual>
</toast>
"@

    $xmlDoc = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xmlDoc.LoadXml($xmlString)

    # Usar AUMID registrado de Windows PowerShell para que Windows 10/11 muestre el toast nativo sin descartarlo
    $appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
    $toast = New-Object Windows.UI.Notifications.ToastNotification $xmlDoc
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
    $notifier.Show($toast)
    Write-Output "SUCCESS"
} catch {
    # Fallback a System.Windows.Forms.NotifyIcon si ToastGeneric estuviera restringido
    try {
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $notify = New-Object System.Windows.Forms.NotifyIcon
        $notify.Icon = [System.Drawing.SystemIcons]::Information
        $notify.BalloonTipTitle = $Title
        $notify.BalloonTipText = $Message
        $notify.Visible = $true
        $notify.ShowBalloonTip(8000)
        Start-Sleep -Seconds 5
        $notify.Dispose()
        Write-Output "FALLBACK_SUCCESS"
    } catch {
        Write-Error $_.Exception.Message
    }
}

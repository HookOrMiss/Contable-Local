param(
    [string]$Title = "Aura Vault • Recordatorio de Actualización",
    [string]$Message = "Hoy es día 15 [o fin de mes]: Recuerda actualizar tus cuentas bancarias, extractos e inversiones."
)

try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = "WindowsRuntime"] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = "WindowsRuntime"] | Out-Null
    
    $xmlString = @"
<toast>
    <visual>
        <binding template="ToastGeneric">
            <text>$Title</text>
            <text>$Message</text>
        </binding>
    </visual>
</toast>
"@

    $xmlDoc = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xmlDoc.LoadXml($xmlString)
    
    $toast = New-Object Windows.UI.Notifications.ToastNotification $xmlDoc
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Aura Vault")
    $notifier.Show($toast)
    Write-Output "SUCCESS"
} catch {
    # Fallback a BurntToast o System.Windows.Forms.NotifyIcon si ToastGeneric estuviera restringido
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $notify = New-Object System.Windows.Forms.NotifyIcon
        $notify.Icon = [System.Drawing.SystemIcons]::Information
        $notify.BalloonTipTitle = $Title
        $notify.BalloonTipText = $Message
        $notify.Visible = $true
        $notify.ShowBalloonTip(10000)
        Start-Sleep -Seconds 1
        $notify.Dispose()
        Write-Output "FALLBACK_SUCCESS"
    } catch {
        Write-Error $_.Exception.Message
    }
}

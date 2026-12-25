# reads the text on every picture of a folder with the text reader built into Windows
param([string]$dir)
$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime];[void][Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime];[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics,ContentType=WindowsRuntime];[void][Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$as=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Wait-Op($op,$t){$k=$as.MakeGenericMethod($t).Invoke($null,@($op));$k.Wait();$k.Result}
$eng=$null;foreach($n in 'ru','uk','be','bg'){if($null -eq $eng){$eng=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($n))}};if($null -eq $eng){exit 3}
foreach($f in Get-ChildItem -LiteralPath $dir -Filter *.png){
  $file=Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile])
  $st=Wait-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $dec=Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($st)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp=Wait-Op ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $r=Wait-Op ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult]);$st.Dispose()
  foreach($l in $r.Lines){$x0=1e9;$y0=1e9;$x1=0;$y1=0;foreach($w in $l.Words){$b=$w.BoundingRect;$x0=[Math]::Min($x0,$b.X);$y0=[Math]::Min($y0,$b.Y);$x1=[Math]::Max($x1,$b.X+$b.Width);$y1=[Math]::Max($y1,$b.Y+$b.Height)}
    "$($f.BaseName)`t$([int]$x0)`t$([int]$y0)`t$([int]$x1)`t$([int]$y1)`t$($l.Text)"}}

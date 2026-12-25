# AutoArchive

Программа для Windows: берёт от 1 до 5 записей GTA 5 RP и песню, сама находит попадания и монтирует архив под бит.

- 1920×1080, 60 кадров в секунду, склейки и выстрелы на бит
- быстрый монтаж для быстрых песен, спокойный с замедлением для медленных
- песня по ссылке: Spotify, SoundCloud, YouTube
- моушн блюр, логотип или анимация поверх видео, выбор папки для готовых архивов

Discord: https://discord.gg/P8E6BExGKe · Telegram: https://t.me/soulstriggerbot

## Установка

Скачай `AutoArchive-Setup.exe` в разделе Releases и запусти. Нужен Windows 10 или 11 (64 бита). Всё остальное уже внутри.

У программы нет цифровой подписи, поэтому Windows может показать предупреждение: «Подробнее», затем «Выполнить в любом случае».

Попадания ищутся по цифрам урона на экране. С другим интерфейсом или размером экрана программа может находить их хуже.

## Запуск из исходников

Нужны [Node.js](https://nodejs.org), [FFmpeg](https://ffmpeg.org) в PATH и [yt-dlp.exe](https://github.com/yt-dlp/yt-dlp/releases) в папке `app/bin`. Затем запусти `start.bat`.

## Сборка установщика

В отдельной папке: `npm i electron rcedit electron-builder`. Затем:

```
node app/desktop/build.mjs <эта папка> <папка с ffmpeg.exe>
```

Готовый файл: `AutoArchive-Setup.exe` рядом с папкой `app`.

Звуки и их источники: [app/sounds/README.txt](app/sounds/README.txt).

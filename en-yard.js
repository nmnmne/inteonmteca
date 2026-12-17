/* English for the legacy courtyard and listening room. Defer after playlist-data.js.
   Preserve catalog keys, user imports, chat, input values, device names, bilingual
   flashcard content, original files and application state. No network or render loop. */
(() => {
  'use strict';
  if (!document.getElementById('yard-map-sources') || document.documentElement.hasAttribute('data-yard-en')) return;
  document.documentElement.setAttribute('data-yard-en','');
  document.documentElement.lang='en';
  const albums = {
  "media/Memphis/Матт - Memphis.flac": [
    "Matt",
    "Memphis"
  ],
  "media/Deadsouls/Матт - Deadsouls.flac": [
    "Matt",
    "Deadsouls"
  ],
  "media/Echoes Resurface/Матт - Echoes Resurface.flac": [
    "Matt",
    "Echoes Resurface"
  ],
  "media/God Is Dead/Матт - God Is Dead.flac": [
    "Matt",
    "God Is Dead"
  ],
  "media/Heavenly  Melody/Sonyx - Heavenly  Melody.flac": [
    "Sonyx",
    "Heavenly  Melody"
  ],
  "media/High Stage Of Reality/Матт - High Stage Of Reality.flac": [
    "Matt",
    "High Stage Of Reality"
  ],
  "media/inteonmteca_/Матт - Inteonmteca_.flac": [
    "Matt",
    "Inteonmteca_"
  ],
  "media/inteonmteca_/ыьек - Inteonmteca_.flac": [
    "smtr",
    "Inteonmteca_"
  ],
  "media/Kimpintyau/Матт- Высоко до предела.flac": [
    "Matt",
    "High to the Limit"
  ],
  "media/Last_Eclipse/Матт - Last Eclipse (Negative Space Resonance).flac": [
    "Matt",
    "Last Eclipse (Negative Space Resonance)"
  ],
  "media/Light Of The Night/Sonyx - Light Of The Night [Матт remix].flac": [
    "Sonyx",
    "Light Of The Night [Matt remix]"
  ],
  "media/Light Of The Night/Sonyx - Light Of The Night.flac": [
    "Sonyx",
    "Light Of The Night"
  ],
  "media/Liquid Hard Lines/Матт - Liquid Hard Lines.flac": [
    "Matt",
    "Liquid Hard Lines"
  ],
  "media/Loud Silence (Shifting Reality)/Матт - Loud Silence (Shifting Reality).flac": [
    "Matt",
    "Loud Silence (Shifting Reality)"
  ],
  "media/M/ыьек - M.flac": [
    "smtr",
    "M"
  ],
  "media/Mtx/Матт feat. ыьек - Mtx.flac": [
    "Matt feat. smtr",
    "Mtx"
  ],
  "media/N01Dentity/Матт - N01Dentity.flac": [
    "Matt",
    "N01Dentity"
  ],
  "media/Pvvmb/ыьек - Pvvmb.flac": [
    "smtr",
    "Pvvmb"
  ],
  "media/Random Spiral/Матт - Random Spiral.flac": [
    "Matt",
    "Random Spiral"
  ],
  "media/Виртуальная реальность/Матт - Виртуальная реальность.flac": [
    "Matt",
    "Virtual Reality"
  ],
  "media/Лифт моего времени/Матт - Лифт моего времени.flac": [
    "Matt",
    "The Elevator of My Time"
  ]
};
  for (const track of window.INTEONMTECA_PLAYLIST || []) {
    if (!track.imported && Object.hasOwn(albums, track.id)) [track.artist,track.title]=albums[track.id];
  }
  const dict = {
  "Кубические траектории":"Cubic Paths",
  "Куб Мандельброта":"Mandelbrot Cube",
  "Протонные огни":"Proton Lights",
  "Интеонмтека — Погрузись в глубину звука": "Inteonmteca — Dive Into Sound",
  "Погрузись в глубину звука. Почувствуй волновую природу мира — музыку, которая остаётся внутри": "Dive into sound. Feel the world in waves of music that stay with you",
  "Навигация": "Navigation",
  "вход": "sign in",
  "тема": "theme",
  "чат": "chat",
  "Настройки звука": "Sound settings",
  "Звук": "Sound",
  "Посетители и посещения": "Visitors and visits",
  "Уникальные посетители": "Unique visitors",
  "Посещения": "Visits",
  "Проигрыватель": "Player",
  "Треки": "Tracks",
  "Выбери": "Choose",
  "свой звук": "your sound",
  "пульт": "console",
  "Аудиофайлы": "Audio files",
  "Перетащите аудиофайлы на пульт или выберите их с устройства. Сохранение в этом браузере": "Drop audio files onto the mixer or choose them from your device. Files are saved in this browser",
  "Импорт": "Import",
  "Скачать обработанный FLAC или": "Download mastered FLAC or",
  "Мастеры": "Masters",
  "Запись микса": "Record mix",
  "Горячие клавиши": "Keyboard shortcuts",
  "Пульт сведения": "DJ mixer",
  "Во весь экран": "Fullscreen",
  "Панели контроллера": "Controller panels",
  "Дека": "Deck",
  "Микшер": "Mixer",
  "Кроссфейдер": "Crossfader",
  "Кроссфейдер между A и": "Crossfader between A and",
  "Вернуть кроссфейдер в центр": "Center the crossfader",
  "Резкая кривая кроссфейдера": "Sharp crossfader curve",
  "Резкая кривая для скретча": "Sharp curve for scratching",
  "Студия готова": "Studio ready",
  "от всех наших": "from all of us",
  "Музыка, люди, вайб. Уже здесь": "Music, people, good vibes. All here",
  "Сведения о дворе и источники карты": "About the courtyard and map credits",
  "О дворе": "About the courtyard",
  "Источники карты": "Map credits",
  "Двор и голограмма Уральска": "The courtyard and the Uralsk hologram",
  "Контуры двора и улицы": "Courtyard and street outlines",
  "Городской слой улиц": "City streets",
  "и": "and",
  "Плотность застройки": "Building density",
  "Высоты дальних кварталов условны": "Distant building heights are approximate",
  "Закрыть": "Close",
  "закрыть поле": "close field",
  "виртуальный пропуск": "virtual pass",
  "почта": "email",
  "твоя почта": "your email",
  "получить код": "send code",
  "код входа": "sign-in code",
  "войти": "sign in",
  "выйти": "sign out",
  "закрыть": "close",
  "Чат": "Chat",
  "Закрыть чат": "Close chat",
  "Развернуть чат": "Expand chat",
  "сообщение": "message",
  "написать в воздух": "write into the air",
  "отправить сообщение": "send message",
  "Вы уверены, что хотите удалить сообщение": "Delete this message",
  "Да": "Yes",
  "Нет": "No",
  "состояние среды": "ambience",
  "Закрыть меню тем": "Close themes",
  "палитра": "palette",
  "Матовый углерод": "Matte carbon",
  "случайная смена через": "shuffle every",
  "минута": "minute",
  "другая сейчас": "shuffle now",
  "Мягкий верх": "Soft highs",
  "Меньше резкости": "Less harshness",
  "Ровная громкость": "Even volume",
  "Ночной": "Night",
  "Яркий": "Bright",
  "Глубокий бас": "Deep bass",
  "Ровный": "Flat",
  "Обработка звука": "Audio processing",
  "Пресет": "Preset",
  "Свои настройки": "Custom",
  "дБ": "dB",
  "Частота ВЧ-фильтра": "Treble filter frequency",
  "кГц": "kHz",
  "Высокие частоты": "Treble",
  "Бас": "Bass",
  "Компрессия": "Compression",
  "Вкл": "On",
  "Выкл": "Off",
  "Закрыть настройки звука": "Close sound settings",
  "Эффекты после перехода": "Post-transition effects",
  "Не удалось свести трек": "Could not mix track",
  "Не удалось загрузить трек": "Could not load track",
  "Для сведения нужна свободная дека": "Free a deck to mix",
  "Подготовка трека": "Preparing track",
  "Эффекты перед переходом": "Pre-transition effects",
  "Сведение": "Mixing",
  "Компактный DJ-пульт": "Compact DJ console",
  "Активная дека": "Active deck",
  "Предыдущий трек": "Previous track",
  "Воспроизвести": "Play",
  "Автовоспроизведение": "Autoplay",
  "Сводить со случайным треком перед окончанием": "Mix in a random track as the current one ends",
  "Авто": "Auto",
  "Следующий трек": "Next track",
  "Сведения о дворе": "About the courtyard",
  "Развернуть плеер": "Expand player",
  "Плейлист активной деки": "Active deck playlist",
  "Закрыть плейлист": "Close playlist",
  "Выбрать трек": "Choose track",
  "Плеер": "Player",
  "Выбрать трек для деки": "Choose a track for deck",
  "Приостановить деку": "Pause deck",
  "Воспроизвести деку": "Play deck",
  "Выйти": "Exit",
  "На весь экран": "Fullscreen",
  "Весь двор": "Full courtyard",
  "Выйти из полноэкранного режима": "Exit fullscreen",
  "Развернуть сайт на весь экран": "View site in fullscreen",
  "Развернуть двор на всю область браузера": "Fill the browser with the courtyard",
  "Треки · Дека": "Tracks · Deck",
  "Окно": "Window",
  "Развернуть полный DJ-пульт": "Expand DJ console",
  "Вернуть компактный плеер": "Return to compact player",
  "Полный DJ-пульт": "Full DJ console",
  "Компактный плеер": "Compact player",
  "Пульт": "Console",
  "Свернуть": "Minimize",
  "Рабочий стол": "Desktop",
  "Приложения": "Apps",
  "Открыть DJ-пульт": "Open DJ console",
  "Открыть": "Open",
  "Развернуть": "Restore",
  "Винил": "Vinyl",
  "Магнитофон": "Tape",
  "Спектр": "Spectrum",
  "Орбита": "Orbit",
  "Уровни": "Levels",
  "Рельеф": "Terrain",
  "Сигнал": "Signal",
  "Горизонт": "Horizon",
  "Восемь экранов плеера": "Eight player views",
  "Экраны": "Views",
  "Следующий экран": "Next view",
  "Экран плеера": "Player view",
  "Плавная смена экранов": "Smooth transitions",
  "Автосмена экранов": "Auto-switch views",
  "Смена": "Auto",
  "Скрыть экраны": "Hide views",
  "Музыка": "Music",
  "Свернуть чат": "Collapse chat",
  "Вращайте верхнюю площадку джога для скретча. За ребристый обод можно подогнать скорость. Стрелки двигают джог с клавиатуры": "Spin the top of the jog wheel to scratch. Turn its rim to adjust speed or use the arrow keys",
  "Вращайте диск по часовой стрелке для ускорения, против — для замедления. Можно использовать стрелки": "Turn clockwise to speed up or counterclockwise to slow down. You can also use the arrow keys",
  "Вращайте диск, чтобы изменить постоянный темп. Можно использовать стрелки": "Turn the wheel to set the tempo or use the arrow keys",
  "Сохранять тональность при изменении темпа": "Preserve pitch when changing tempo",
  "Дека свободна": "Deck empty",
  "Загрузите трек": "Load a track",
  "Свободна": "Empty",
  "Сетка долей недоступна": "Beat grid unavailable",
  "Изменить масштаб волны": "Zoom waveform",
  "Масштаб волны": "Waveform zoom",
  "Позиция на волне деки": "Waveform position on deck",
  "Коснитесь волны или потяните для перемотки. Стрелки — по доле, с Shift — точнее": "Tap or drag to seek. Use arrow keys to move by one beat or hold Shift for fine adjustment",
  "Плейлист деки": "Playlist for deck",
  "Поиск": "Search",
  "Поиск по плейлисту деки": "Search playlist on deck",
  "Подборка и сортировка деки": "Filter and sort deck",
  "Подборка и сортировка": "Filter and sort",
  "Подборка": "Collection",
  "Все треки": "All tracks",
  "Избранное": "Favorites",
  "Порядок": "Sort by",
  "Порядок плейлиста": "Playlist order",
  "Название": "Title",
  "Артист": "Artist",
  "Тональность": "Key",
  "Длительность": "Duration",
  "Готово": "Done",
  "Треки для деки": "Tracks for deck",
  "В этой подборке нет треков": "No tracks in this collection",
  "Предыдущий трек в списке деки": "Previous track on deck",
  "Следующий трек в списке деки": "Next track on deck",
  "Удалить выбранный импорт": "Remove selected import",
  "Загрузить выбранный трек в деку": "Load selected track on deck",
  "Загрузить в деку": "Load onto deck",
  "Загрузить": "Load",
  "Совместить темп и долю со второй декой": "Sync tempo and beat with the other deck",
  "Поставить точку на паузе или вернуться к ней при воспроизведении": "Set a cue while paused or return to it during playback",
  "Скретч на деке": "Scratch on deck",
  "Скретч": "Scratch",
  "Загрузка звука": "Loading audio",
  "Диапазон фейдера темпа деки": "Tempo fader range on deck",
  "Диапазон фейдера": "Fader range",
  "Фейдер темпа деки": "Tempo fader on deck",
  "Замедлить на": "Slow down by",
  "Исходный темп": "Original tempo",
  "Сбросить темп": "Reset tempo",
  "Ускорить на": "Speed up by",
  "Режим джога деки": "Jog mode on deck",
  "Подгонять скорость, пока удерживаете джог": "Bend pitch while holding the jog wheel",
  "Подгонка": "Nudge",
  "Изменять темп вращением джога": "Turn the jog wheel to change tempo",
  "Темп": "Tempo",
  "Петля на деке": "Loop on deck",
  "Включить или выключить петлю": "Toggle loop",
  "Длина петли в долях на деке": "Loop length in beats on deck",
  "Укоротить петлю на деке": "Halve loop on deck",
  "Количество долей": "Beat count",
  "Удлинить петлю на деке": "Double loop on deck",
  "Подгонка скорости диском деки": "Nudge with jog wheel on deck",
  "Темп диском деки": "Adjust tempo with jog wheel on deck",
  "Играет": "Playing",
  "Пауза": "Pause",
  "Доля": "Beat",
  "из": "of",
  "Перейти к точке": "Go to cue",
  "на": "at",
  "Для удаления нажмите с Shift или удерживайте": "Shift-click or hold to delete",
  "Поставить точку": "Set cue",
  "на деке": "on deck",
  "Матт": "Matt",
  "Низкие частоты": "Bass",
  "Средние частоты": "Midrange",
  "Фильтр. Влево — ФНЧ, вправо — ФВЧ": "Filter. Turn left for low-pass or right for high-pass",
  "Посыл на эхо": "Echo send",
  "Аудиофайл недоступен. Импортируйте его снова": "Audio file unavailable. Import it again",
  "автовыравнивание при воспроизведении": "automatic volume leveling during playback",
  "Треки не найдены": "No tracks found",
  "Удалить импортированный трек": "Remove imported track",
  "Отмена": "Cancel",
  "Удалить": "Remove",
  "Не удалось удалить сохранённый трек": "Could not delete the saved track",
  "Предпрослушивание": "Cue",
  "в наушниках": "in headphones",
  "канал": "channel",
  "Громкость канала": "Channel volume",
  "Стоп": "Stop",
  "Стерео": "Stereo",
  "Наушники · объём": "Spatial headphones",
  "Запись мастер-выхода началась": "Recording the master output",
  "Дека A · пуск / пауза": "Deck A · play / pause",
  "Дека B · пуск / пауза": "Deck B · play / pause",
  "Стереть": "Clear",
  "цифра": "number",
  "Удерживать срез звука · дека": "Hold to cut sound · deck",
  "Вернуть в центр": "Center",
  "Полный экран": "Fullscreen",
  "Поиск трека": "Find a track",
  "Обработанные треки": "Mastered tracks",
  "Трек": "Track",
  "Готовых мастеров пока нет": "No masters available yet",
  "Скачать": "Download",
  "бит": "bit",
  "МиБ": "MiB",
  "Выход наушников": "Headphone output",
  "Выключен": "Off",
  "Выбрать устройство": "Select device",
  "Сетка долей": "Beat grid",
  "Исходный": "Original",
  "Применить": "Apply",
  "Привязать долю к позиции деки": "Align beat to deck position",
  "Настроить MIDI-контроллер": "Set up MIDI controller",
  "Основной выход": "Main output",
  "по доступным динамикам": "available speakers",
  "Наушники · виртуальный": "Headphones · virtual",
  "Включить": "Enable",
  "Нажмите": "Press",
  "или запустите деку, чтобы проверить аудиовыход": "or start a deck to test the output",
  "каналов 7.1.4 на отдельных выходах": "discrete 7.1.4 channels",
  "сведён в стерео. Исходная стереопара остаётся спереди": "mixed down to stereo. The original stereo pair stays at the front",
  "Все каналы 7.1.4 сведены в моно": "All 7.1.4 channels mixed down to mono",
  "Все каналы 7.1.4 распределены по выходам": "All 7.1.4 channels assigned to outputs",
  "Нажмите на канал для проверки": "Select a channel to test it",
  "Каналы наушников сведены в моно": "Headphone channels mixed down to mono",
  "Работает виртуальный 7.1.4 в наушниках": "Virtual 7.1.4 headphones active",
  "Работает моно": "Mono active",
  "Работает стерео": "Stereo active",
  "Фронт слева": "Front left",
  "Фронт справа": "Front right",
  "Центр": "Center",
  "Сабвуфер": "Subwoofer",
  "Сзади слева": "Rear left",
  "Сзади справа": "Rear right",
  "Сбоку слева": "Side left",
  "Сбоку справа": "Side right",
  "Сверху спереди слева": "Top front left",
  "Сверху спереди справа": "Top front right",
  "Сверху сзади слева": "Top rear left",
  "Сверху сзади справа": "Top rear right",
  "Аудиовыход": "Audio output",
  "Назначьте отдельный выход и включите наушники на нужном канале": "Select a separate output and enable headphones on the desired channel",
  "Для предпрослушивания нужен доступный отдельный аудиовыход": "Cueing requires a separate audio output",
  "Чтобы показать устройства, браузер может запросить доступ к микрофону. Студия сразу закроет вход": "Your browser may request microphone access to list devices. The studio will immediately close the input",
  "Браузер не предоставил список аудиовыходов": "The browser did not provide an output list",
  "Разрешить показ аудиоустройств": "Allow device discovery",
  "Доступ к аудиоустройствам не предоставлен": "Device access denied",
  "Не удалось выбрать аудиовыход": "Could not select an output",
  "В этом браузере недоступен выбор отдельного аудиовыхода": "This browser cannot select a separate output",
  "Введите BPM от 30 до": "Enter a BPM from 30 to",
  "Сетка": "Grid",
  "сохранена": "saved",
  "Трек доступен до закрытия вкладки. Браузер не сохранил файл": "Available until this tab closes. The browser could not save the file",
  "Импорт аудио": "Import audio",
  "Добавлено треков": "Tracks added",
  "Эти треки уже в плейлисте": "Already in the playlist",
  "Не удалось завершить импорт аудио": "Could not import audio",
  "Микс сохранён": "Mix saved",
  "Браузер не разрешил полноэкранный режим": "Fullscreen denied by browser",
  "Выйти из полного экрана": "Exit fullscreen",
  "Виртуальная реальность": "Virtual Reality",
  "Глубокий ультрамарин": "Deep ultramarine",
  "Песочный сумрак": "Sand twilight",
  "Чернильный туман": "Ink mist",
  "Медный обсидиан": "Copper obsidian",
  "этот файл браузер не играет": "this browser cannot play this file",
  "Не удалось воспроизвести. Повторите попытку": "Playback failed. Try again",
  "нет аудиофайла": "no audio file",
  "ожидает сигнал": "waiting for signal",
  "трек": "track",
  "Загрузка": "Loading",
  "Сейчас играет": "Now playing",
  "Выберите трек": "Choose a track",
  "Загрузка аудио": "Loading audio",
  "соединение с media замедлилось": "media connection slowed down",
  "воспроизведение остановлено": "playback stopped",
  "не удалось загрузить аудиофайл": "could not load audio",
  "ошибка декодирования аудио": "audio decoding failed",
  "формат аудио не поддерживается": "unsupported audio format",
  "не удалось открыть аудиофайл": "could not open audio file",
  "секунда": "second",
  "секунды": "seconds",
  "секунд": "seconds",
  "минуты": "minutes",
  "минут": "minutes",
  "час": "hour",
  "часа": "hours",
  "часов": "hours",
  "неделя": "week",
  "день": "day",
  "дня": "days",
  "дней": "days",
  "войди, чтобы написать": "sign in to write",
  "сервер входа недоступен — попробуй позже": "sign-in server unavailable — try again later",
  "входа не подключён к этому адресу сайта": "sign-in is unavailable at this address",
  "нужна почта: имя": "enter an email address: name",
  "код с экрана": "on-screen code",
  "код не подошёл": "incorrect code",
  "вышли": "signed out",
  "готовим код": "preparing code",
  "код из письма": "email code",
  "код гостевого входа": "guest code",
  "Для удаления сообщений введи код из письма": "Enter your email code to delete messages",
  "код отправлен на": "code sent to",
  "код из письма — для удаления сообщений": "email code required to delete messages",
  "сервер входа недоступен": "sign-in server unavailable",
  "проверяем": "checking",
  "гость": "guest",
  "чат временно недоступен — нет связи с сервером": "chat unavailable — no server connection",
  "сначала почта": "enter your email first",
  "нет связи": "offline",
  "Не удалось загрузить движок": "Could not load engine",
  "Не удалось загрузить пресет": "Could not load preset",
  "Неизвестный адрес пресета": "Unknown preset URL",
  "Некорректный файл пресета": "Invalid preset file",
  "Шейдер пресета не скомпилировался": "Preset shader failed to compile",
  "Потерян контекст": "Lost context",
  "недоступен": "unavailable",
  "Нет сигнала с плеера": "No player signal",
  "Автосмена": "Auto",
  "Предыдущий пресет": "Previous preset",
  "Следующий пресет": "Next preset",
  "Выбрать анимации": "Choose visuals",
  "Вернуть все": "Restore all",
  "Во время музыки двор и MilkDrop сменяют друг друга каждую минуту": "While music plays, the courtyard and MilkDrop alternate every minute",
  "Выбор анимаций": "Choose visuals",
  "Закрыть без сохранения": "Close without saving",
  "Предыдущая анимация": "Previous visual",
  "Посмотреть анимацию": "Preview visual",
  "Следующая анимация": "Next visual",
  "В избранное": "Add to favorites",
  "Оставить выбранные": "Keep selected",
  "Выбор действует до закрытия страницы": "Selection lasts until the page closes",
  "В избранном": "In favorites",
  "Оставить": "Keep",
  "Включи музыку для просмотра": "Play music to preview",
  "Пресет не загрузился. Выберите другой": "Preset failed to load. Choose another",
  "Не удалось запустить": "Could not start",
  "Каталог MilkDrop недоступен": "MilkDrop catalog unavailable",
  "Каталог MilkDrop пуст": "MilkDrop catalog empty",
  "Громкость мастера": "Master volume",
  "Пуск / пауза": "Play / pause",
  "Петля на 4 доли": "4-beat loop",
  "Фильтр": "Filter",
  "Эхо": "Echo",
  "Низкие": "Low",
  "Средние": "Mid",
  "Высокие": "High",
  "частоты": "frequencies",
  "Нота": "Note",
  "Назначено": "Mapped",
  "Назначение отсутствует": "Unmapped",
  "Отменить ожидание": "Cancel learning",
  "Назначить контроллер": "Map controller",
  "Для этого параметра поверните ручку или переместите фейдер": "Turn a knob or move a fader to map this control",
  "Назначение сохранено": "Mapping saved",
  "Назначение действует до закрытия вкладки": "Mapping lasts until this tab closes",
  "Устройства не найдены": "No devices found",
  "Подключите MIDI-контроллер. Он появится в списке": "Connect a MIDI controller to see it here",
  "Вход подключён": "Input connected",
  "Выберите MIDI-вход": "Select MIDI input",
  "Ожидание доступа к": "Waiting for access to",
  "Браузер заблокировал MIDI. Разрешите доступ в настройках сайта и повторите подключение": "MIDI access blocked. Allow MIDI in site settings and reconnect",
  "Не удалось подключиться к MIDI. Проверьте устройство и повторите попытку": "MIDI connection failed. Check your device and retry",
  "Подключить": "Connect",
  "Действие пульта": "DJ action",
  "Снять назначение": "Unmap",
  "Ожидание отменено": "Learning canceled",
  "Поверните ручку или переместите фейдер": "Turn a knob or move a fader",
  "Нажмите кнопку или пэд на контроллере": "Press a button or pad on your controller",
  "Назначение снято": "Mapping removed",
  "Назначение снято в текущей вкладке": "Mapping removed in this tab",
  "недоступен. Откройте студию по HTTPS в браузере с поддержкой": "unavailable. Open the studio over HTTPS in a browser with support for",
  "Подключите контроллер и разрешите сайту доступ к MIDI-входу": "Connect a controller and allow MIDI input access",
  "Этот браузер не поддерживает": "This browser does not support",
  "Не удалось настроить выбранную раскладку. Работает стереовыход": "Could not set the selected layout. Using stereo",
  "Не удалось открыть аудиовыход": "Could not open audio output",
  "Не удалось проверить канал": "Could not test channel",
  "Не удалось запустить деку": "Could not start deck",
  "не смогла открыть": "could not open",
  "В карточке трека нет аудиофайла": "The track has no audio file",
  "Браузер не смог включить обработку скретча": "Scratch processing unavailable",
  "Для скретча этого файла сначала проиграйте несколько секунд": "Play a few seconds first to enable scratching",
  "Для скретча большого файла сначала проиграйте несколько секунд в нужном месте": "Play this part of the track for a few seconds to enable scratching",
  "Не удалось открыть звук для скретча": "Could not open audio for scratching",
  "Для петли нужен BPM трека": "Looping requires a track BPM",
  "Трек короче выбранной петли": "Track shorter than the selected loop",
  "Для SYNC нужен BPM обеих дек": "SYNC requires BPM on both decks",
  "Темпы треков вне диапазона питча": "Tempos outside pitch range",
  "Этот браузер не поддерживает выбор выхода наушников": "This browser cannot select a headphone output",
  "Выберите выход наушников, отличный от основного выхода": "Choose a headphone output different from the main output",
  "Не удалось назначить выход наушников": "Could not assign headphone output",
  "Сначала выберите отдельный выход для наушников": "Select a separate headphone output first",
  "Не удалось включить наушники": "Could not enable headphones",
  "Выход наушников изменился. Выберите его заново": "Headphone output changed. Select it again",
  "Браузер не поддерживает запись микса": "Mix recording unsupported",
  "Не удалось записать микс": "Could not record mix",
  "В записи нет аудиоданных": "No audio recorded",
  "Не удалось начать запись": "Could not start recording",
  "Не удалось прочитать аудиофайл": "Could not read the audio file",
  "Браузер не смог открыть этот аудиофайл. Проверьте его формат": "Could not open audio. Check the file format",
  "Выберите непустой аудиофайл": "Choose a nonempty audio file",
  "Аудиофайл": "Audio file",
  "Большой файл доступен для сведения без автоматического анализа": "Large file available for mixing without automatic analysis",
  "Файл доступен для воспроизведения. Браузер не смог выполнить анализ": "Playback available. Automatic analysis failed",
  "Не удалось прочитать файл с устройства": "Could not read file from device",
  "Аудиоданные недоступны": "Audio data unavailable",
  "Сервер не поддерживает чтение фрагментов": "Server does not support range requests",
  "Файл недоступен": "File unavailable",
  "Неполный фрагмент пластинки": "Partial audio segment",
  "Не удалось загрузить настройки": "Could not load settings",
  "Неизвестный порядок выходов": "Unknown output order",
  "Аудиоустройство не приняло раскладку": "Audio device rejected the layout",
  "Каталог": "Library",
  "Музыкальный плеер": "Music player",
  "Управление воспроизведением": "Playback controls",
  "Позиция трека": "Track position",
  "Громкость": "Volume",
  "Кнопками устройства": "Use device buttons",
  "ыьек": "smtr",
  "Ыьек": "smtr",
  "Высоко до предела": "High to the Limit",
  "Прокрутка треков": "Scroll through tracks",
  "Лифт моего времени": "The Elevator of My Time",
  "DJ-пульт": "DJ console",
  "Проигрыватель inteonmteca": "Inteonmteca player",
  "MIDI-вход": "MIDI input",
  "Вкл.": "On",
  "Выкл.": "Off",
  "Палитра": "Palette",
  "Англо-русские карточки": "English–Russian flashcards",
  "Номер карточки": "Card number",
  "Показать перевод": "Show translation",
  "Предыдущая карточка": "Previous card",
  "Следующая карточка": "Next card",
  "Продолжить": "Resume",
  "API входа не подключён к этому адресу сайта": "Sign-in unavailable at this address",
  "Черновик": "Draft",
  "После дождя": "After the Rain",
  "Тропический лес": "Rainforest",
  "Не удалось воспроизвести": "Could not play",
  "Нажмите Play": "Press Play"
};
  const cyr=/[А-Яа-яЁё]/;
  const terms=Object.keys(dict).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&'));
  const match=new RegExp('(^|[^А-Яа-яЁё])('+terms.join('|')+')(?![А-Яа-яЁё])','g');
  const cache=new Map();
  function english(raw) {
    if (!raw || !cyr.test(raw)) return raw;
    const saved=cache.get(raw);
    if (saved) return saved;
    const s=raw.trim();
    const out=Object.hasOwn(dict,s) ? raw.replace(s,dict[s]) : raw.replace(match,(_,sep,key)=>sep+dict[key]);
    if (cache.size>=512) cache.clear();
    if (raw.length<200 && !cyr.test(out)) cache.set(raw,out);
    return out;
  }

  const clock=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const chatStyle=document.createElement('style');
  chatStyle.textContent='html[data-yard-en] .chat-panel::before{content:"chat"}';
  document.head.appendChild(chatStyle);
  const attrs=['aria-label','title','placeholder','alt','aria-description','aria-valuetext'];
  const skip='script,style,noscript,textarea,[contenteditable]:not([contenteditable=false]),#chat-stream,.chat-line,.chat-text,[translate=no],.dd-browse-row,.compact-artist,.dd-browse-copy,#sink-select option:not([value=""]),#midi-device option[value]';
  const metadata='.dd-track-text h2,.dd-artist,.compact-song,.compact-recall span';
  const setting={subtree:true,childList:true,attributes:true,attributeFilter:attrs,characterData:true};
  function attribute(el,key){
    const val=el.getAttribute(key);
    if (!val || !cyr.test(val) || el.closest(skip+','+metadata)) return;
    let out;
    // A selected song can be an imported title. Translate only control text.
    if (val.startsWith('Избранное — ')) out='Favorites — '+val.slice('Избранное — '.length);
    else if (val.startsWith('Выбрать трек для деки ')) out=val.replace('Выбрать трек для деки ','Choose a track for deck ');
    else out=english(val);
    if (out!==val) el.setAttribute(key,out);
  }
  function textNode(n){
    const raw=n.data;
    const el=n.parentElement;
    if (!el || !cyr.test(raw) || el.closest(skip)) return;
    if (el.id==='auth-hint' && raw!=='вход') return;
    if (el.matches('p.hint') && document.getElementById('remove-confirm')) return;
    if (el.matches('#yard-system-clock,time[data-yard-clock]')) {n.data=clock.format(new Date());return}
    if (el.id==='notice' || el.matches('.import-note')) {
      const ix=raw.indexOf(' · ');
      if (ix>0) {
        const part=raw.slice(0,ix);
        const result=part==='Микс сохранён'?'Mix saved'+raw.slice(ix):part+english(raw.slice(ix));
        if(result!==raw) n.data=result;
        return;
      }
    }
    if (el.closest(metadata) && !['Дека свободна','Загрузите трек','Выбрать трек','Плеер'].includes(raw)) return;
    const out=english(raw);
    if (out!==raw) n.data=out;
  }
  function branch(n){
    if(n.nodeType===3){ textNode(n); return; }
    if(n.nodeType!==1 || n.matches(skip)) return;
    for(const key of attrs) if(n.hasAttribute(key)) attribute(n,key);
    if(n.matches('meta[name=description],meta[property^="og:"],meta[name^="twitter:"]')) attribute(n,'content');
    for(let c=n.firstChild;c;c=c.nextSibling) branch(c);
  }
  branch(document.documentElement);
  // Observe only actual labels and new nodes. Never visit the rest of the DOM
  // on deck ticks or drawing updates. Disconnect while applying our own writes.
  const watcher=new MutationObserver(changes=>{
    watcher.disconnect();
    try {
      for(const m of changes) {
        if(!m.target.isConnected) continue;
        if(m.type==='attributes') attribute(m.target,m.attributeName);
        else if(m.type==='characterData') textNode(m.target);
        else for(const n of m.addedNodes) if(n.isConnected) branch(n);
      }
    } finally { watcher.observe(document.documentElement,setting); }
  });
  watcher.observe(document.documentElement,setting);
})();

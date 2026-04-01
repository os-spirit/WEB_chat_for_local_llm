# Ollama Local Chat UI

Локальный веб-интерфейс для общения с `Ollama` через модель `qwen2.5-coder:3b`.

## Что умеет

- чат в формате диалога
- история сообщений в одном окне
- загрузка и предпросмотр изображений
- отправка сообщения по `Enter`
- очистка истории чата

## Важно про картинки

Интерфейс умеет прикреплять изображения, но `qwen2.5-coder:3b` не является vision-моделью. Это значит:

- картинку можно загрузить и увидеть в интерфейсе
- текущая модель не будет распознавать содержимое изображения

Если нужен именно анализ изображений, надо запускать сервер с vision-моделью в `Ollama`.

Пример:

```bash
OLLAMA_MODEL=llava:7b OLLAMA_SUPPORTS_IMAGES=true npm start
```

## Запуск на текущем компьютере

Требования:

- установлен `Node.js`
- установлен и запущен `Ollama`
- скачана модель `qwen2.5-coder:3b`

Команды:

```bash
cd /home/osspiritai/Desktop/OSspiritAI_Py
ollama list
npm start
```

После запуска откройте в браузере:

```text
http://127.0.0.1:3000
```

Для медленного железа, например Raspberry Pi, таймаут запроса к `Ollama` уже увеличен до `300` секунд. При желании его можно поменять через переменную окружения:

```bash
OLLAMA_TIMEOUT_MS=240000 npm start
```

## Как запустить на другом компьютере

### Установка на Ubuntu

Установить `Node.js`:

```bash
sudo apt update
sudo apt install -y nodejs npm
```

Проверить:

```bash
node -v
npm -v
```

Установить `Ollama`:

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

Проверить:

```bash
ollama --version
```

Скачать модель:

```bash
ollama pull qwen2.5-coder:3b
```

### Установка на Windows

1. Установить `Node.js` с официального сайта:
   `https://nodejs.org/`
2. Установить `Ollama` с официального сайта:
   `https://ollama.com/download/windows`
3. Открыть `PowerShell` или `cmd`.
4. Проверить установку:

```powershell
node -v
npm -v
ollama --version
```

5. Скачать модель:

```powershell
ollama pull qwen2.5-coder:3b
```

### Дальше одинаково для Ubuntu и Windows

1. Скопировать папку проекта на другой компьютер.
2. Открыть терминал в папке проекта.
3. Запустить сервер:

```bash
npm start
```

4. Открыть в браузере:

```text
http://127.0.0.1:3000
```

## Если хотите открыть с другого устройства в сети

По умолчанию сервер слушает только локальный адрес `127.0.0.1`.

Если хотите открыть интерфейс с другого компьютера в той же сети, запускайте так:

```bash
HOST=0.0.0.0 npm start
```

Тогда открыть можно будет по IP нужного компьютера:

```text
http://IP_ВАШЕГО_КОМПЬЮТЕРА:3000
```

## Полезные команды

Проверить, что `Ollama` видит модель:

```bash
ollama list
```

Проверить, загружена ли модель сейчас в память:

```bash
ollama ps
```

## Файлы проекта

- [server.js](/home/osspiritai/Desktop/OSspiritAI_Py/server.js) — локальный HTTP-сервер и прокси к `Ollama`
- [public/index.html](/home/osspiritai/Desktop/OSspiritAI_Py/public/index.html) — разметка интерфейса
- [public/app.js](/home/osspiritai/Desktop/OSspiritAI_Py/public/app.js) — логика чата
- [public/styles.css](/home/osspiritai/Desktop/OSspiritAI_Py/public/styles.css) — стили
- [package.json](/home/osspiritai/Desktop/OSspiritAI_Py/package.json) — запуск через `npm start`

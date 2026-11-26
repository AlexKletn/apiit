# Как участвовать в разработке Apiit

[English version](CONTRIBUTING.md) · [README](README.md)

Соблюдайте [соглашение о качестве кода](CODE_QUALITY.md) и пишите сообщения
коммитов на английском по [Conventional Commits](COMMIT_CONVENTIONS.ru.md).
Размещайте изменения в соответствующем модуле TypeScript в `src/`. При изменении
поведения добавляйте или обновляйте соответствующие тесты Jest в `tests/`.

Перед отправкой pull request запустите проверки из корня репозитория Apiit.
Рекомендации по выбору проверок описаны в [AGENTS.md](AGENTS.md).

```sh
npm ci
npm exec -- eslint --ext .ts src tests
npm run build
npm exec -- jest --runInBand
```

При изменении публичного API обновите примеры и запустите
`npm run build:docs`. Опишите, что изменилось и как вы это проверили. Если
изменение зависит от среды выполнения, укажите использованную версию браузера
или Node.js.

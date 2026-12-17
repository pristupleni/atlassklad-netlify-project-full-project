# АтласСклад — Flutter Android проект (сборка APK)

Внутри этого архива находятся исходники Flutter-приложения **АтласСклад** с нативными разрешениями Android (Камера для QR и фото, Микрофон для аудио, Контакты, Хранилище и прямые переходы в Telegram / WhatsApp).

## Способ 1: Собрать APK через Android Studio на вашем компьютере
1. Откройте папку проекта `flutter_atlassklad` в **Android Studio** (убедитесь, что установлен Flutter SDK и плагин Flutter).
2. При необходимости откройте `lib/main.dart` и проверьте адрес вашего опубликованного веб-приложения в `defaultAppUrl`.
3. В терминале Android Studio выполните:
   ```bash
   flutter create . --platforms=android
   flutter pub get
   flutter build apk --release
   ```
4. Готовый установочный файл появится по пути: `build/app/outputs/flutter-apk/app-release.apk`.

## Способ 2: Автоматическая сборка APK через GitHub
1. Загрузите содержимое папки `flutter_atlassklad` (включая `.github`) в корень репозитория на GitHub.
2. Откройте вкладку **Actions** -> **Build Android APK** -> **Run workflow**.
3. Скачайте готовый `AtlasSklad-Release-APK` (`.apk` файл) из секции **Artifacts**.

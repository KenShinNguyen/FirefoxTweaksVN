## Firefox và mpv

[Bộ cài Firefox + mpv 2.0](https://github.com/KenShinNguyen/mpv-config/blob/master/SUITE.md) quản lý bốn preset và sao lưu trước khi cập nhật. Để dùng riêng công cụ Firefox, chạy từ thư mục repo với Python 3.11 trở lên.

```sh
python3 tools/firefox_profiles.py list
python3 tools/firefox_profiles.py validate
python3 tools/firefox_profiles.py build balanced user-balanced.js
```

Chọn `balanced`, `performance`, `privacy` hoặc `low-memory` trong [danh sách preset](firefox/presets.json). Lệnh `build` chỉ tạo tệp mới. Dùng bộ cài chung để ghép preset vào hồ sơ hiện có và hoàn tác sau này.

- [Cài Handlers Helper cho Firefox](userscript/Handlers%20Helper.md)
- [Cấu hình mpv và chuyển từ ytproxy cũ](mpv/README.md)

Nếu đã cài `mpv/scripts/ytproxy`, hãy chuyển thư mục này ra ngoài `scripts`
trước khi mở lại mpv. Bản cũ tắt xác minh chứng chỉ TLS.

## Userscript

Cài Violentmonkey hoặc Tampermonkey trước, rồi bấm tên script để cài. Trừ các script có ghi chú riêng, script tự cập nhật từ nhánh `main`.

Nếu đã cài một script từ trước mà trình quản lý không báo bản mới, hãy bấm cài lại một lần; cài đặt cũ vẫn được giữ.

| Script | Công dụng |
| --- | --- |
| [Handlers Helper](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/Handlers%20Helper.user.js) | Kéo thả link, ảnh, video sang mpv (Windows, Linux). [Hướng dẫn](userscript/Handlers%20Helper.md) |
| [Handlers Helper (macOS)](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/Handlers%20Helper%20macOS.user.js) | Bản dành cho macOS, chỉ cài một trong hai |
| [MPV-M3U8 Video Detector](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/m3u8.user.js) | Tìm link HLS, DASH và video trên trang, mở bằng mpv hoặc tải bằng yt-dlp. Tắt được theo từng trang |
| [Maximize Video](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/maximizevideo.user.js) | Phóng video kín cửa sổ, hình trong hình |
| [YouTube CPU Tamer](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/youtubecputamer.user.js) | Gom tác vụ hẹn giờ của YouTube để giảm tải CPU |
| [YouTube JS Engine Tamer](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/youtubejsenginetamer.user.js) | Vá mã JavaScript của YouTube cho nhẹ hơn. Không tự cập nhật. [Kiến trúc](userscript/youtubejsenginetamer.ARCHITECTURE.md) |
| [Reject serviceWorker Auto](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/rejectserviceWorkerAuto.user.js) | Chặn và gỡ Service Worker, trừ các trang bạn cho phép |
| [PreventPageVisibilityAuto](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/disablepagevisibilityauto.user.js) | Không cho trang biết bạn đã chuyển tab |
| [TextZoomAuto](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/textzoomauto.user.js) | Ép cỡ chữ theo từng trang |
| [InstantPage Super Lite](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/instantpagesuperlite.user.js) | Tải trước trang khi rê chuột lên link |
| [Lazyloadfier](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/lazyloadfier.user.js) | Hoãn tải video, âm thanh và ảnh do trang chèn thêm cho tới khi cuộn tới gần |
| [Toggle Fullscreen Button](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/fullscreenbuttonmobile.user.js) | Chạm ba lần hoặc chạm ba ngón để bật/tắt toàn màn hình |
| [Fullscreen Hotkey Mobile YouTube](https://raw.githubusercontent.com/KenShinNguyen/FirefoxTweaksVN/main/userscript/mobileyoutubefullscreenhotkey.user.js) | Phím F bật/tắt toàn màn hình trên m.youtube.com |
| [Bypass All Shortlinks](https://greasyfork.org/scripts/431691) | Bỏ qua trang rút gọn link. Script của Bloggerpemula, cài và cập nhật từ Greasy Fork; chạy trên hầu hết mọi trang, kể cả YouTube |

Khi sửa một script, hãy tăng `@version`. CI chạy `node tools/check-userscripts.cjs` và báo lỗi nếu quên.

Hai bản Handlers Helper được sinh từ `tools/handlers-helper/source.js`. Hãy sửa tệp đó rồi chạy `node tools/handlers-helper/build.cjs`, đừng sửa thẳng hai tệp trong `userscript`.

# Source
[Firefox's Best Addon Collection & Tweak](https://voz.vn/t/tong-hop-nhung-addon-chat-cho-firefox-chromium.682181/)

[Firefox Max Speed UserJS](https://raw.githubusercontent.com/FirefoxUniverse/FirefoxTweaksVN/main/user.js)

[Telegram Channel](https://t.me/phatquangphochieu)

# License
Free for personal use.

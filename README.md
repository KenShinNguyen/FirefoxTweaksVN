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

# Source
[Firefox's Best Addon Collection & Tweak](https://voz.vn/t/tong-hop-nhung-addon-chat-cho-firefox-chromium.682181/)

[Firefox Max Speed UserJS](https://raw.githubusercontent.com/FirefoxUniverse/FirefoxTweaksVN/main/user.js)

[Telegram Channel](https://t.me/phatquangphochieu)

# License
Free for personal use.

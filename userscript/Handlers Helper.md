# Handlers Helper — kéo thả link sang mpv

Userscript cho Firefox: kéo một link/ảnh/video rồi thả theo một hướng để mở nó bằng mpv
(hoặc streamlink, yt-dlp, gallery-dl) qua scheme `mpv://`. Có hai bản, cài **một** trong hai:

| Bản | File | Gom nhiều link |
| --- | --- | --- |
| Windows / Linux | [`Handlers Helper.user.js`](Handlers%20Helper.user.js) | giữ chuột phải trên link ~0,2 giây |
| macOS (Apple Silicon M1 trở lên, cả Intel) | [`Handlers Helper macOS.user.js`](Handlers%20Helper%20macOS.user.js) | **⌥ Option + click** vào link |

Mở link "Raw" của file trên GitHub là Tampermonkey/Violentmonkey hiện nút cài. Cả hai bản đều có
`@updateURL`, nên tự cập nhật từ nhánh `main`.

## Cách dùng

- **Kéo thả theo hướng** (mặc định 4 hướng, đổi 8 hướng trong menu của userscript):

  | Hướng | Mặc định | protocol_hook chạy |
  | --- | --- | --- |
  | ↑ | `pipe` | phát trong mpv (YouTube đi thẳng qua ytdl_hook của mpv) |
  | ↓ | `ytdl` | tải về bằng yt-dlp |
  | ← | `stream` | streamlink (livestream) |
  | → | `mpv` | phát trong mpv |

  Giá trị khác: `iptv`, `mpva` (chỉ tiếng), `ytdla` (tải tiếng), `mg` (gallery-dl); bản macOS
  có thêm `iina`. Để trống = tắt hướng đó.
- Nhãn đi theo con trỏ cho biết thả ở đó sẽ mở bằng gì. Không có nhãn = thả ở đó không làm gì,
  nên muốn huỷ thì kéo về chỗ cũ, bấm **Esc**, hoặc thả ra ngoài cửa sổ (thanh tab, desktop).
  Thả vào ô nhập chữ cũng không gửi gì (coi như dán link vào ô đó).
- **Gom nhiều link**: gom từng link (giữ chuột phải, hoặc ⌥-click trên macOS), link được viền
  vàng; làm lại trên link đó để bỏ. Kéo thả **bất kỳ** link nào sau đó sẽ gửi cả batch.
  **Esc** bỏ batch mà không gửi. Chỉ gom được link `http(s)`; link `javascript:`, `mailto:`... bị bỏ qua.

## Chuỗi hoạt động

```
Firefox + Handlers Helper ──mpv://ACTION/BASE64(link link ...)/?referer=...──▶ mpv
   └─ protocol_hook.lua (mpv-config) đọc ACTION, kiểm tra từng link, rồi:
        play / mpvy ─▶ phát trong mpv ─▶ http-ytproxy tự bật với link YouTube
        stream      ─▶ streamlink
        ytdl, ytdla ─▶ yt-dlp
        mg          ─▶ gallery-dl
```

- Dùng `protocol_hook.lua` trong repo [mpv-config](https://github.com/KenShinNguyen/mpv-config)
  hoặc bản giống hệt trong thư mục [`mpv/`](../mpv) của repo này. Ai đã chép bản cũ từ đây
  trước 12/2026 nên chép lại: bản cũ cho trang web chèn lệnh vào máy Windows.
  Userscript tự mã hoá các ký tự `| ^ { } \ "` trong link và referer, vì `protocol_hook` của
  mpv-config từ chối cả lần gửi nếu gặp chúng.
- [mpv-http-ytproxy](https://github.com/KenShinNguyen/mpv-http-ytproxy) tăng tốc YouTube khi
  **mpv tự phát** link: hướng `mpv` và `pipe`. `stream` (streamlink) và `ytdl` (yt-dlp tải về)
  chạy chương trình riêng nên không qua proxy.
- http-ytproxy tự đứng ngoài khi mpv đã có proxy khác. Đặt `proxy=` trong
  `script-opts/protocol_hook.conf`, hoặc dùng action `mpv69` / `ls69` (proxy cố định
  `127.0.0.1:9966`), là tắt http-ytproxy cho lần phát đó.

## macOS (Apple Silicon)

1. Cài mpv theo hướng dẫn của mpv-config (`brew install deus0ww/tap/mpv`), rồi đưa mpv.app vào
   Applications để macOS biết app nào nhận link `mpv://`:

   ```sh
   ln -sfn "$(brew --prefix)/opt/mpv/mpv.app" /Applications/mpv.app
   open -a mpv   # mở một lần cho macOS đăng ký scheme mpv://, rồi tắt
   ```

2. Cài `Handlers Helper macOS.user.js`, rồi gỡ bản Windows nếu đã cài (hai bản cùng chạy sẽ
   gửi hai lần).
3. Lần đầu kéo thả, Firefox hỏi mở `mpv://` bằng app nào: chọn **mpv.app** và tick "luôn dùng".
   Đổi lại sau ở `about:preferences` → **Ứng dụng** → `mpv`.

Khác biệt so với bản Windows:

- **Gom link bằng ⌥ Option + click.** Trên macOS menu chuột phải bật ngay lúc nhấn nút (pref
  `ui.context_menus.after_mouseup` không có tác dụng), còn trackpad không có kiểu "giữ" chuột
  phải, nên cách giữ chuột phải của bản Windows không dùng được.
- **mpv.app chỉ chạy một cửa sổ.** Link mới mở khi mpv đang chạy sẽ vào luôn cửa sổ đó, không
  mở cửa sổ mới như trên Windows.
- mpv.app mở từ trình duyệt vẫn tìm thấy `yt-dlp`, `streamlink`, `gallery-dl` cài bằng Homebrew:
  mpv tự thêm `/opt/homebrew/bin` vào `PATH` khi chạy dưới dạng app.
- Chỉ nhận các giá trị hướng mà `protocol_hook` hiểu (bảng ở trên, thêm `mpvp`, `mpvi`,
  `mpv69`, `ls69`). Giá trị lạ không hiện nhãn và thả ra không làm gì, vì mpv.app có thể cắt
  mất `mpv://` và lúc đó `protocol_hook` chỉ nhận ra link của các action nó biết.
- **`iina`**: gửi link sang [IINA](https://iina.io) bằng `iina://weblink?url=...`, không qua
  `protocol_hook` (không có referer, cờ HLS, http-ytproxy). Mỗi lần thả gửi một link; khi đang
  gom batch, link đầu được gửi, phần còn lại vẫn giữ để lần thả sau gửi tiếp.

## Sửa lỗi

- Thả mà không có gì xảy ra: bật **Debug Log** trong menu userscript, mở Console (⌘⌥K / Ctrl+Shift+K)
  xem dòng `Handlers Helper`.
- mpv mở rồi báo `protocol_hook: tu choi URL khong an toan`: chạy mpv với
  `--msg-level=protocol_hook=debug` để xem lý do; đó là kiểm tra an toàn của mpv-config.
- Hai bản userscript được viết để giống nhau, trừ các đoạn đánh dấu `macOS`. Sửa một bản thì
  sửa luôn bản kia.

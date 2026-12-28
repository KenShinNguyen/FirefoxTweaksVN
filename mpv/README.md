# mpv config

Bộ config mpv dùng kèm [Handlers Helper](../userscript/Handlers%20Helper.user.js) và
[protocol_hook](scripts/protocol_hook.lua) để mở video từ Firefox bằng mpv.

## Chuyển từ ytproxy cũ

1. Thoát mpv và sao lưu cấu hình. Nếu có `scripts/ytproxy/main.lua`, chuyển **cả thư mục**
   `scripts/ytproxy` ra ngoài `scripts`. Chép đè cấu hình sẽ để lại script cũ.
   Script này tắt xác minh chứng chỉ TLS và dùng cổng cố định 12081.
2. Giữ nguyên `scripts/http-ytproxy` nếu đã cài bản mới. Với bản cài mới hoàn toàn,
   mpv có thể phát trực tiếp. Để dùng proxy, tải
   [mpv-http-ytproxy](https://github.com/KenShinNguyen/mpv-http-ytproxy)
   và chạy `./build.sh` trên Linux/macOS hoặc
   `powershell -ExecutionPolicy Bypass -File install.ps1` trên Windows từ thư mục mã nguồn.
   Trình cài tạo chứng chỉ riêng. Không chép khóa của bản cũ sang.
3. Mở lại mpv. Bản mới chọn cổng động, bật xác minh TLS và chỉ áp dụng cho tệp đang phát.
   Để so sánh với phát trực tiếp, chạy `mpv --script-opts-append=http-ytproxy=no "<URL>"`.

## Cài đặt

Dùng mpv 0.40 trở lên. Nếu đã cài [mpv-config](https://github.com/KenShinNguyen/mpv-config),
hãy giữ bộ cấu hình đó. Nếu dùng bộ gọn ở đây, chép các tệp theo hướng dẫn bên dưới
vào thư mục cấu hình của mpv:

| Hệ điều hành | Thư mục config (`~~/`) |
| --- | --- |
| Windows | `%APPDATA%\mpv` (hoặc `mpv\portable_config` cạnh `mpv.exe`) |
| macOS | `~/.config/mpv` |
| Linux | `~/.config/mpv` |

- `mpv.conf` — config chính, chạy được trên cả ba hệ điều hành.
- `profiles.conf` — các tuỳ chọn **chỉ đúng trên một hệ điều hành**. mpv không tự đọc
  file này, phải bỏ dấu `#` ở dòng `include=~~/profiles.conf` trong `mpv.conf`.
- `yt-dlp.conf` — chép vào thư mục config của yt-dlp, không phải của mpv.
- `scripts/`, `script-opts/` — giữ nguyên tên thư mục.

Trong [protocol_hook.conf](script-opts/protocol_hook.conf), `quit_after_ytdl=yes`
giao tất cả link cho yt-dlp chạy nền rồi thoát nếu chỉ mở mpv để tải.
Đặt `no` để bỏ lệnh thoát hoặc `managed` để theo dõi tiến độ trong mpv.
Với `managed`, đóng mpv trong lúc tải sẽ hủy tác vụ. Để trống `allowed_apps`
để chặn trang web tự chọn ứng dụng ngoài qua tham số `app`.

Kiểm tra config có lỗi hay không:

```sh
mpv --no-config --version          # phiên bản mpv
mpv "https://www.youtube.com/watch?v=..."   # xem log ở dòng đầu
```

Dòng nào sai, mpv báo ngay khi khởi động kèm **tên file và số dòng** — sửa đúng chỗ đó.

`protocol_hook.lua` cần mpv 0.38 trở lên và giống hệt bản trong
[mpv-config](https://github.com/KenShinNguyen/mpv-config); sửa ở đó rồi chép sang đây. Nó chỉ
nhận link mạng (`https`, `hls`, `rtmp`...), không mở file trên máy, và mặc định tắt `?app=`
(xem `allowed_apps` trong `script-opts/protocol_hook.conf`).

## Lỗi thường gặp

### `Option gpu-api: 'd3d11' isn't supported`

```
Option gpu-api: 'd3d11' isn't supported
Error parsing option gpu-api (option parameter could not be parsed)
/Users/mac/.config/mpv/profiles.conf:6: setting option gpu-api='d3d11' failed.
```

`d3d11` là Direct3D 11, **chỉ có trên Windows**. Trên macOS chỉ có OpenGL (qua lớp
cocoa-cb) và Vulkan (qua MoltenVK, còn thử nghiệm); trên Linux là OpenGL/Vulkan.

Cách sửa: mở đúng file và đúng dòng mà mpv chỉ ra, đổi thành

```
gpu-api=auto
gpu-context=auto
```

`auto` tự chọn d3d11 khi chạy trên Windows, nên không mất gì cả. Ai vẫn muốn ép API
theo từng máy thì để trong `profiles.conf` rồi gọi bằng
`mpv --profile=gpu-windows` / `--profile=gpu-macos` / `--profile=gpu-linux`.

Không dùng được `profile-cond=platform=='windows'` cho việc này: `gpu-api` phải được
đặt **trước** khi cửa sổ video mở ra, còn auto profile chỉ chạy lúc bắt đầu load file,
lúc đó VO đã khởi tạo xong rồi.

> Lỗi này chỉ làm hỏng đúng dòng đó, mpv vẫn chạy tiếp. Nếu video không phát được thì
> nguyên nhân nằm ở lỗi bên dưới.

### `could not find firefox cookies database`

```
ytdl_hook: ERROR: could not find firefox cookies database in '/Users/mac/Library/Application Support/Firefox/Profiles'
ytdl_hook: youtube-dl failed: unexpected error occurred
cplayer: Failed to recognize file format.
cplayer: Exiting... (Errors when loading file)
```

Đây mới là lỗi làm video không phát được. `cookies-from-browser` là tất-cả-hoặc-không-gì:
yt-dlp tìm không ra `cookies.sqlite` thì báo lỗi và bỏ luôn video, chứ không chạy tiếp
mà không có cookies. mpv không nhận được link nào nên báo `Failed to recognize file format`.

yt-dlp chỉ tìm ở đúng một chỗ mặc định của Firefox gốc:

| Hệ điều hành | Nơi yt-dlp tìm |
| --- | --- |
| Windows | `%APPDATA%\Mozilla\Firefox\Profiles` |
| macOS | `~/Library/Application Support/Firefox/Profiles` |
| Linux | `~/.mozilla/firefox` (Firefox 147+: `~/.config/mozilla/firefox`) |

Nếu thư mục đó không có `cookies.sqlite` — hay gặp khi bạn dùng LibreWolf, Zen, Waterfox,
Floorp, Firefox Nightly, bản portable, hoặc profile để ở ổ khác — thì phải chỉ đường dẫn
tay. Lấy đường dẫn thật ở `about:support` → **Thư mục hồ sơ** (Profile Directory) → Open/Show,
rồi dán vào sau `firefox:`

```
ytdl-raw-options-append=cookies-from-browser=firefox:/Users/mac/Library/Application Support/LibreWolf/Profiles/xxxxxxxx.default
```

Ba cách xử lý, chọn một:

1. **Không cần cookies** — cứ để dòng `cookies-from-browser` ở dạng comment trong `mpv.conf`.
   Video công khai vẫn xem bình thường, chỉ mất phần đánh dấu đã xem (`mark-watched`) và
   video giới hạn tuổi / riêng tư.
2. **Chỉ đúng đường dẫn profile** như ví dụ trên.
3. **Xuất riêng file cookies** bằng addon dạng "cookies.txt" rồi trỏ thẳng vào nó, khỏi phụ
   thuộc vị trí profile:

   ```
   ytdl-raw-options-append=cookies=/Users/mac/cookies.txt
   ```

Kiểm tra riêng phần cookies trước khi sửa mpv.conf:

```sh
yt-dlp --cookies-from-browser firefox -F "https://www.youtube.com/watch?v=..."
```

### `Failed to recognize file format`

Câu này gần như luôn là hệ quả của việc yt-dlp chết trước đó, chứ bản thân file không sai.
Đọc ngược lên vài dòng, tìm dòng `ytdl_hook: ERROR:` đầu tiên và sửa đúng nguyên nhân đó.
Chạy lại với `--msg-level=ytdl_hook=debug` để thấy đầy đủ lệnh yt-dlp mà mpv gọi:

```sh
mpv --msg-level=ytdl_hook=debug "https://www.youtube.com/watch?v=..."
```

Nếu yt-dlp báo lỗi ngay cả khi chạy tay thì cập nhật nó trước, YouTube đổi liên tục:

```sh
yt-dlp -U        # hoặc: brew upgrade yt-dlp / pipx upgrade yt-dlp
```

### Link playlist / radio mix (`&list=RD...&start_radio=1`)

`mpv.conf` bật sẵn `ytdl-raw-options-append=yes-playlist=`, nên link kiểu
`watch?v=...&list=RD...` sẽ được mở thành cả danh sách chứ không phải một video.
Muốn chỉ xem đúng video đang bấm thì bỏ phần `&list=...` khỏi link, hoặc chạy

```sh
mpv --ytdl-raw-options-append=no-playlist= "https://www.youtube.com/watch?v=..."
```

## Tuỳ chọn đã đổi tên

mpv 0.38 bỏ `--focus-on-open` và thay bằng `--focus-on`, nên `mpv.conf` ở đây dùng
`focus-on=never`. Ai còn xài mpv 0.37 trở về trước thì đổi lại thành `no-focus-on-open`.

## Đồng bộ dành cho người bảo trì

Sửa và kiểm thử `scripts/protocol_hook.lua` tại **mpv-config**. Từ thư mục gốc
FirefoxTweaksVN, với hai repo nằm cạnh nhau, chạy các lệnh sau để cập nhật bản
phân phối, đối chiếu nội dung và thử hai userscript bằng Node.js 22 và LuaJIT.

```sh
python3 tools/sync-protocol.py --from-repo ../mpv-config --update
python3 tools/sync-protocol.py --from-repo ../mpv-config
node --test _tests/*.test.cjs
```

Đưa cả tệp Lua và `_tests/protocol_hook.sha256` vào cùng thay đổi. CI chạy
`python3 tools/sync-protocol.py` để kiểm tra checksum bản đã nhập. Đối chiếu
với mã nguồn mới nhất cần có bản checkout mpv-config và cờ `--from-repo`.

## Kiểm tra tương thích v1.2

Đặt ba bản clone cạnh nhau rồi chạy `python3 tools/update/manage.py check` từ
[mpv-config](https://github.com/KenShinNguyen/mpv-config/tree/main/tools/update).
Công cụ so sánh `mpv_url` trong [compatibility.json](../tools/compatibility.json),
hai phiên bản Handlers Helper và mã băm của handler. Trình quản lý userscript
tiếp tục cập nhật bản đã cài trong Firefox.

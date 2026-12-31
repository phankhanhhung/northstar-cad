# CAD cho NorthStar

Ứng dụng `northstar.cad` chạy tại `/cad` trong Home với quyền `drive.files` của gói CORE.
Quyền truy cập từng tệp và thư mục do Drive kiểm soát.
Bản đầu dùng trình soạn thảo web của [Open CAD Studio v2026.53](https://github.com/HakanSeven12/OpenCADStudio/releases/tag/v2026.53).
Trình duyệt cần hỗ trợ WebAssembly và WebGL 2.

## Dùng với Drive

- Trong Drive, chọn **Mới** rồi chọn **Bản vẽ DWG mới** hoặc **Bản vẽ DXF mới**.
  Tệp tải lên có đuôi `.dwg` và `.dxf` cũng mở bằng CAD khi ứng dụng được cấp quyền.
- Tệp đã tải lên trước khi cài CAD có thể vẫn mang loại tệp thường. Nếu Home hỗ trợ
  chọn tệp đính kèm, vào CAD, chọn **Nhập tệp cũ**, chọn tệp và nơi lưu bản CAD.
  Tệp cũ vẫn giữ nguyên. Trên Home cũ, tải xuống rồi tải lại lên Drive sau khi cài CAD.
- Chọn **Lưu** hoặc nhấn Ctrl+S (⌘S trên Mac). Lần đầu, đặt tên và chọn nơi lưu.
  Các lần sau cập nhật đúng tệp đã mở. Chọn **Mở từ Drive** để đổi tệp.
- Chọn **Lưu bản sao** hoặc nhấn Ctrl+Shift+S để giữ nguyên bản gốc.
  Nếu Drive báo có phiên bản khác, hãy lưu bản sao rồi so sánh hai tệp.
- **Đã lưu trên máy, chờ đồng bộ Drive** có nghĩa là trình duyệt đã nhận dữ liệu.
  Đợi **Đã lưu trên Drive** trước khi mở trên máy khác.
- Nếu thấy **Drive đã nhận bản trước. Còn thay đổi mới cần lưu.**, hãy lưu thêm
  một lần trước khi đóng bản vẽ. Các nét vẽ thêm trong lúc lưu vẫn ở trong CAD.
- Mỗi lần chỉ làm việc với một bản vẽ Drive trong CAD. Hãy lưu trước khi chuyển
  ứng dụng ở thanh điều hướng của Home. Bản này chưa tự lưu hoặc đồng soạn.
- Để giữ nguyên mọi bản ghi của một bản thiết kế cũ, hãy **Lưu bản sao** trước
  khi chỉnh sửa. Trên cặp mẫu 2016 ở `tests/fixtures/plot`, khi ghi lại, engine
  loại hai khối kích thước không được tham chiếu (`*D1`, `*D2`, tổng cộng 20
  đối tượng). Tên khối đang dùng có thể đổi khi lưu DWG. Bộ thử đối chiếu
  các đối tượng còn được tham chiếu, gồm đường 10 m, kích thước, sáu khung nhìn,
  và kiểm tra tên ba bố cục in. Kết quả không bảo đảm mọi thuộc tính của mọi tệp CAD.

Hai loại tệp `northstar.cad.dwg` và `northstar.cad.dxf` được đăng ký trong manifest.
CAD dùng `host.disk` của Home, lưu trực tiếp dữ liệu nhị phân và dùng phiên bản đã mở
hoặc đã lưu làm mốc khi ghi. Chỉ xác nhận với trình soạn thảo khi Home nhận tệp.
Mỗi thông báo giữa hai cửa sổ đều được kiểm tra nguồn và cửa sổ gửi.
Trình đóng gói cấp hai tham số `embed=1` và `automation=1` cho cầu nối WASM trong
iframe srcdoc cùng nguồn. Chế độ này tắt danh sách bản vẽ gần đây và bản lưu tự động
của riêng Open CAD Studio để tránh lưu thêm bản vẽ ngoài phạm vi tài khoản.

## Chạy trên máy

Cần Python 3.11 trở lên và Node.js 22 trở lên, với lệnh `python` có trong PATH.
- Chạy `npm run dev:drive` để mở [Drive và CAD](http://acme.localhost:5188/drive).
  Môi trường Home thử nghiệm dùng kho riêng của trình duyệt. Đặt biến `CAD_PORT` nếu cần đổi cổng.
  Bộ thử dùng repo Drive đã build tại `../northstar-drive` hoặc đường dẫn trong `DRIVE_REPO`,
  có `dist/version`, các thành phần trong `.northstar/components` và bộ công cụ trong `node_modules`.
  Có thể đặt `TEST_SHELL` tới thư mục `packages/test-shell` đã build của NorthStar
  để dùng Home mới, bao gồm **Nhập tệp cũ**. Nếu bỏ trống, bộ thử dùng Home của repo Drive.
- Chạy `npm run dev` để mở [CAD độc lập](http://127.0.0.1:5187/cad) với chức năng tải tệp xuống.
  Dừng bằng Ctrl+C.

Lần đầu, trình đóng gói tải ZIP phát hành vào `dist/northstar-cache` và kiểm tra SHA-256.
Lệnh `npm run build` tạo `dist-remote`. Gói web này dùng WASM đã biên dịch từ
[mã nguồn của bản phát hành](https://github.com/HakanSeven12/OpenCADStudio/tree/ee68090f69da8216cb73d8d25d8a2f1caef09f03).
Thay đổi mã Rust trên nhánh hiện tại sẽ chưa có hiệu lực trong bản này.
Xem `Trunk.toml` để biên dịch bản web từ mã nguồn. Khi đổi phiên bản cần cập nhật
thông tin gói trong `northstar/build.py`, tên hai tệp trong `northstar/boot.js` và nhãn trong `northstar/app.js`.

## Kiểm tra

- `npm test` kiểm tra manifest, quyền truy cập, định dạng tệp và xung đột phiên bản.
- Với bộ công cụ NorthStar có sẵn, chạy `ns build` rồi `ns walk --shell <thư-mục-test-shell>`.
  Bài thử mở CAD trong Home, vẽ và sửa trên kho riêng rồi so sánh hình học sau mỗi lần mở lại.
- Sau `ns build`, dùng Node 24 và `npm run test:drive` để chạy CAD, Drive và Home trong
  Chromium với máy chủ mô phỏng của Drive. Có thể đặt `CHROME_PATH` tới trình duyệt.
  Bài thử dùng hồ sơ trống để kiểm tra tệp trên máy chủ và lưu ảnh ở `dist/qa-drive`.
- Sau `npm run build`, chạy `npm run test:fixtures` để nhập cặp bản vẽ DWG/DXF
  từ `tests/fixtures/plot` vào Drive trên máy, kiểm tra tên các layout, đường vẽ sau khi
  chỉnh sửa và cách xử lý khi hai thẻ cùng thay đổi một tệp.
- Trình soạn thảo chạy trong iframe cùng nguồn. Gói này dùng cho thử nghiệm nội bộ,
  không đăng ký service worker của trang gốc hoặc nạp mã phân tích lượt truy cập.

Xem [LICENSE](../LICENSE) và [THIRD_PARTY.md](../THIRD_PARTY.md) của dự án gốc.

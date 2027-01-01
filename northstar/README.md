# CAD cho NorthStar

Ứng dụng `northstar.cad` chạy tại `/cad` trong Home với quyền `drive.files` của gói CORE.
Quyền truy cập từng tệp và thư mục do Drive kiểm soát.
Bản đầu dùng trình soạn thảo web của [Open CAD Studio v2026.53](https://github.com/HakanSeven12/OpenCADStudio/releases/tag/v2026.53).
Trình duyệt cần hỗ trợ WebAssembly và WebGL 2.

## Thử nghiệm Memory64 cục bộ

Sau khi dựng gói WASM32 thông thường, chạy `npm run build:dual -- NORTHSTAR_ROOT NEW_OUTPUT`. Dùng đường dẫn tuyệt đối tới NorthStar có `scripts/wasm/graphics-build.py` và thư mục đích mới bên ngoài hai repo. Cần Python 3.12+, nightly có rust-src, cache Cargo đủ phụ thuộc đã khóa, Iced đúng phiên bản và WASI SDK. Trỏ `WASM_BINDGEN` đến CLI 0.2.130 cho lần dựng WASM64.

Gói `NEW_OUTPUT/pair` dùng cùng kiến trúc cho ứng dụng và Worker, giữ riêng gói 32 đã xác minh. Có thể thêm `--pair-only DIST32 DIST64` khi đã có hai gói để kiểm tra và ghép lại. Lệnh này giữ nguyên `dist-remote` và không phát hành.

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
- Khi chỉnh sửa bản thiết kế cũ, dùng **Lưu bản sao** để giữ nguyên tệp gốc.
  Khi ghi tệp, CAD giữ các khối kích thước không có tham chiếu từ trước.
  Dữ liệu đã mất trong những lần lưu bằng bản cũ cần lấy từ phiên bản trước
  của tệp trên Drive hoặc từ bản sao gốc.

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

### Dựng engine cho Drive

`npm run build` tạo `dist-remote`. Lần đầu cần Git với lịch sử chứa
[mã nguồn v2026.53](https://github.com/HakanSeven12/OpenCADStudio/tree/ee68090f69da8216cb73d8d25d8a2f1caef09f03),
Rust có target `wasm32-unknown-unknown`, `wasm-bindgen-cli` 0.2.108 theo Cargo.lock
và Clang có hỗ trợ wasm32. Trên Windows có thể đặt `CC_wasm32_unknown_unknown`
và `AR_wasm32_unknown_unknown` tới `clang.exe` và `llvm-ar.exe` của WASI SDK.

`northstar/engine.py` trích xuất đúng commit đã ghim vào thư mục tạm, áp dụng
[`keep-dimension-blocks.patch`](keep-dimension-blocks.patch) và [`web-frames.patch`](web-frames.patch), rồi biên dịch ứng dụng
bằng `cargo build --locked`. Phần chuẩn bị hình kích thước chạy trước khi chuyển
bản vẽ cho worker. Chỉ các khối vừa bị thay thế trong bước này và không còn ai
tham chiếu mới có thể bị loại. Worker và tài nguyên tĩnh đến từ ZIP cùng phiên bản
được kiểm tra SHA-256. Các thay đổi khác trên nhánh Rust của fork không tham gia
vào bản dựng này.

Để mỗi tệp tải lên qua Wrangler nằm trong giới hạn 300 MiB, gói phát hành
nén WASM bằng gzip và so sánh SHA-256 sau giải nén với bản biên dịch gốc.
Trình duyệt cần hỗ trợ `DecompressionStream('gzip')`. Trình nạp giải nén
theo luồng trong khi tải để WebAssembly có thể biên dịch ngay.

Gói WASM trong `dist/northstar-cache` được lưu theo commit, nội dung bản vá
và phiên bản wasm-bindgen. Mỗi lần đóng gói đều kiểm tra lại SHA-256 của từng
tệp đã tạo. Khi nâng engine, cập nhật `northstar/build.py`, `northstar/engine.py`
và nhãn trong `northstar/app.js`, rồi kiểm tra lại bản vá với mã nguồn mới.

### Hàng đợi giao diện web

Trước khi đánh thức giao diện, bộ hẹn giờ kiểm tra các hàng đợi điều khiển,
lệnh của Home, tệp kéo thả, ảnh tải xong và lỗi giải mã. Chỉ bộ xử lý cũ
lấy phần tử khỏi hàng đợi. Khoảng kiểm tra điều khiển là 16 ms. Nhịp phông
vẫn là 300 ms và giữ nguyên cơ chế tự lưu của phiên độc lập. Cả hai bản vá
đều tham gia tính khóa bộ nhớ đệm của engine.

Khi phóng to hoặc thu nhỏ, các sự kiện đầu vào vẫn cập nhật camera ngay.
Trên web, mỗi thay đổi camera đặt lại bộ hẹn giờ cho lượt vẽ sau khi dừng
theo `Scene::NAV_SETTLE_MS`. Việc tô sáng dưới con trỏ đứng yên dùng mốc
`HOVER_DWELL_MS` của CAD. Một thông báo cũ đến sau lần đổi camera tiếp
theo phải chờ đủ thời gian mới được dò đối tượng. Khi rê chuột hoặc đang
dùng lệnh chọn, CAD vẫn kiểm tra con trỏ theo lịch tương tác bình thường.

Trong NorthStar, `scripts/render/graphics/cad-zoom.mjs` kiểm tra camera,
tô sáng và chọn nét sau khi cuộn. Xem thêm chế độ `GRAPHICS_CAD_COMPARE_ROOT`
trong `scripts/render/graphics/README.md` để đo xen kẽ hai bản dựng.

Khi dựng bản web từ mã nguồn đã ghim, CAD ghi các đoạn vào một vùng nhớ
liên tục theo thứ tự đối tượng. Độ dài tính từ những đoạn thực ghi, kể cả
khi có tọa độ không hợp lệ bị bỏ qua. Khung nhìn đơn có từ 100.000 nét
dựng sẵn vùng dữ liệu có thể sửa từng đối tượng ngay lúc mở. Vùng đệm
WebGL dự trữ tối đa 16.384 đoạn và vẫn có thể dựng lại khi cần.

Với bộ đệm nét giữ lại từ 100.000 đoạn, Rust báo số byte trong lúc
cấp phát. `build.py` chèn `wire-buffer.js` vào mã liên kết của ứng dụng.
Chỉ khi đích, kiểu cấp phát và kích thước trùng khớp, WebGL nhận gợi ý
`STATIC_COPY` cho bộ đệm được nạp bằng lệnh sao chép. Giữ nguyên chiều dài
và cách ghi từng đoạn. Nếu thiếu hàm báo kích thước hoặc khác quy ước
đệm của WGPU, mã liên kết giữ gợi ý mặc định. Không sửa prototype WebGL.

Với ít nhất 100.000 vùng nét có dữ liệu, chỉ mục trên web chia mỗi nhóm
256 vùng thành các nhóm nhỏ 16 vùng. Khi nhóm lớn cắt mép khung nhìn,
chỉ các nhóm nhỏ còn cắt mép mới cần kiểm tra từng vùng. Các nhóm
nằm trọn trong khung giữ thứ tự vẽ và các khoảng trống giữa những dải
nét. Chỉ mục phụ được dựng và hủy cùng chỉ mục chính. Khi cập nhật
nguồn, so sánh kết quả của `WireCullIndex::visible` với `visible_wire_ranges`,
kể cả ở ngưỡng 100.000, nhóm cuối thiếu phần tử và biên không hữu hạn.

Các lô từ 4.096 đoạn dùng chung bộ chỉ số `0, 1, 2, 0, 2, 5` để tái sử
dụng hai đỉnh trùng nhau. Khi cập nhật nguồn cần kiểm tra lại quy ước đỉnh
của `wire.wgsl` và `wire_indexed.wgsl`, rồi so ảnh trước và sau khi cuộn,
kéo bản vẽ, kéo điểm điều khiển, hoàn tác và làm lại.

## Kiểm tra

- `npm test` kiểm tra manifest, quyền truy cập, định dạng tệp và xung đột phiên bản.
- Với bộ công cụ NorthStar có sẵn, chạy `ns build` rồi `ns walk --shell <thư-mục-test-shell>`.
  Bài thử mở CAD trong Home, vẽ và sửa trên kho riêng rồi so sánh hình học sau mỗi lần mở lại.
- Sau `ns build`, dùng Node 24 và `npm run test:drive` để chạy CAD, Drive và Home trong
  Chromium với máy chủ mô phỏng của Drive. Có thể đặt `CHROME_PATH` tới trình duyệt.
  Bài thử dùng hồ sơ trống để kiểm tra tệp trên máy chủ và lưu ảnh ở `dist/qa-drive`.
- Sau `npm run build`, chạy `npm run test:fixtures` để nhập cặp bản vẽ DWG/DXF
  từ `tests/fixtures/plot` vào Drive trên máy. Bộ thử lưu và mở lại hai lần,
  so sánh đủ 38 đối tượng ban đầu theo handle, kể cả 20 đối tượng của `*D1`
  và `*D2`, khối đang dùng `*D3`, kích thước 10 m, sáu khung nhìn và tên
  ba bố cục in. Tệp DXF còn được kiểm tra trực tiếp các bản ghi khối.
  Kiểm thử này chỉ bao quát các thuộc tính và tệp mẫu nêu trên.
- Trình soạn thảo chạy trong iframe cùng nguồn. Gói này dùng cho thử nghiệm nội bộ,
  không đăng ký service worker của trang gốc hoặc nạp mã phân tích lượt truy cập.

Xem [LICENSE](../LICENSE) và [THIRD_PARTY.md](../THIRD_PARTY.md) của dự án gốc.

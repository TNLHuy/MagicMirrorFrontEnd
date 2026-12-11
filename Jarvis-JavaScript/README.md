# Jarvis JavaScript

Animation Jarvis tách từ mã nguồn có sẵn trong `resources/app/app/components/visualizers`, chuyển sang JavaScript thuần và Canvas 2D. Không cần React, Next.js, TypeScript hoặc bước biên dịch.

## Chạy bằng Electron

Cài Node.js, mở terminal trong thư mục này rồi chạy:

```powershell
npm install
npm start
```

Giao diện có ba nút chuyển trạng thái và danh sách sáu kiểu animation gốc. Chỉ sao chép animation và ảnh liên quan; không có chatbot, nhận dạng giọng nói, kết nối AI hay chức năng điều khiển máy tính.

Có thể xem bằng trình duyệt với `npm run preview`, sau đó mở `http://127.0.0.1:3033`. `npm run check` kiểm tra cú pháp JavaScript, các nhánh vẽ Canvas, dọn vòng lặp và vòng đời module.

Thư mục `previews` chứa ảnh chụp trực tiếp từ Electron. Đã chạy thử cả sáu kiểu và ba nút trạng thái bằng Electron; module MagicMirror² đã được kiểm tra vòng đời bằng bộ mô phỏng, chưa chạy trong một bản cài MagicMirror² thực tế.

## Cài vào MagicMirror²

Copy toàn bộ thư mục `modules/MMM-Jarvis` sang `MagicMirror/modules/MMM-Jarvis`. Thêm vào mảng `modules` trong `config/config.js`:

```javascript
{
  module: 'MMM-Jarvis',
  position: 'middle_center',
  config: {
    size: 440,
    mode: 'frequency-ring',
    state: 'idle',
    accent: '34, 211, 238',
    logo: 'logo.png'
  }
}
```

Module animation không cần `node_helper.js`: không thực hiện công việc backend. Node.js và Electron do MagicMirror² cung cấp. Nếu nối AI hoặc microphone, xử lý chúng trong module riêng và gửi notification:

```javascript
this.sendNotification('JARVIS_STATE', 'idle');
this.sendNotification('JARVIS_STATE', 'listening');
this.sendNotification('JARVIS_STATE', 'thinking');
// Tùy chọn: 64 dải âm thanh, mỗi giá trị từ 0 đến 1.
this.sendNotification('JARVIS_FFT', new Array(64).fill(0));
// Chỉ gửi tới một instance (identifier của instance nhận):
this.sendNotification('JARVIS_STATE', { identifier: 'module_0_MMM-Jarvis', state: 'thinking' });
```

## Dùng trực tiếp trong JavaScript

Nạp `MMM-Jarvis.css`, `phase.css`, rồi `JarvisVisuals.js` và `JarvisVisualizer.js`, theo đúng thứ tự. Tạo lõi sau khi container đã gắn vào DOM:

```javascript
const jarvis = new JarvisVisualizer(document.getElementById('jarvis'), {
  assetsPath: 'modules/MMM-Jarvis/assets/',
  mode: 'frequency-ring',
  state: 'idle'
});
jarvis.setState('listening');
jarvis.setState('thinking');
jarvis.setFFT(new Array(64).fill(0));
jarvis.setMode('original');
// Khi tháo giao diện:
jarvis.destroy();
```

Trong cửa sổ xem thử có sẵn `window.jarvis` để tích hợp từ renderer.

## Trạng thái và kiểu hiển thị

- `idle`: mờ hơn, các vòng tiếp tục xoay nhẹ như bản gốc; không đóng băng hoàn toàn.
- `listening`: lõi sáng, vòng trạng thái giữ yên; không tự thu microphone.
- `thinking`: thêm vệt sáng chạy quanh lõi, một vòng mỗi 1,5 giây.

Các kiểu: `frequency-ring` (Voice Core mặc định), `classic-rings`, `arc-reactor`, `sphere-nodes`, `quarter-rings`, `original` (HUD cung vàng).

Đây là cách ánh xạ trạng thái từ bản gốc: lắng nghe và suy nghĩ trong cuộc hội thoại dùng trạng thái vẽ `active`, phân biệt bằng lớp `.jv-core-phase`. Không dùng `status=listening` của bản gốc vì trạng thái đó thể hiện đang kết nối. FFT mặc định bằng 0; không giả lập dữ liệu microphone.

## Các file chính

```text
Jarvis-JavaScript/
  main.cjs                   Electron main process
  index.html                 Trang xem thử
  preview.js / preview.css   Điều khiển xem thử
  server.cjs                 Server xem thử Node.js
  modules/MMM-Jarvis/
    MMM-Jarvis.js            Module MagicMirror²
    JarvisVisualizer.js      API JavaScript chung
    JarvisVisuals.js         Thuật toán Canvas từ mã gốc
    MMM-Jarvis.css           Bố cục lõi và Classic Rings
    phase.css                Hiệu ứng trạng thái từ mã gốc
    assets/                  Logo, vòng và ảnh HUD gốc
  tools/check.cjs            Kiểm tra chuyển đổi
```

## Nguồn và phạm vi

`JarvisVisuals.js` chuyển từ `VoiceCoreVisualizer.tsx`, `coreKit.tsx`, `ArcReactorVisualizer.tsx`, `SphereNodesVisualizer.tsx`, `QuarterRingsVisualizer.tsx`, `OriginalVisualizer.tsx`. Hiệu ứng trạng thái lấy từ `app/globals.css`; Classic Rings dựa trên `JarvisAssistant.tsx`. Ảnh lấy từ `resources/app/public/assets`.

Giữ nguyên nguồn gốc mã/ảnh; không cấp giấy phép mới cho tài nguyên gốc. Khi phân phối tiếp, cần tuân theo quyền sử dụng của mã và hình ảnh nguồn.

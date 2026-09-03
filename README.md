# Tiếng Trung Dolin – Luyện giao tiếp ảo HSK 3.0

Website luyện giao tiếp tiếng Trung theo kiểu **nghe từng câu → dừng 7 giây → học viên trả lời → tự sang câu tiếp theo**.

## Luồng luyện tập

1. Chọn bài.
2. Nhấn ▶ Bắt đầu.
3. Website phát đúng **audio của câu hiện tại**.
4. Khi audio kết thúc, website tự đếm **7 → 6 → ... → 1**.
5. Hết 7 giây, tự động sang câu tiếp theo và phát audio câu mới.
6. Có thể ⏸ tạm dừng, 🔁 nghe lại, ⏮/⏭ chuyển câu và ⏹ dừng.

## Audio

Bộ ZIP ban đầu có 1 MP3 tổng cho mỗi bài. Các file đó đã được tách thành audio từng câu và đặt tại:

```text
audio/questions/bai-1/01.mp3
audio/questions/bai-1/02.mp3
...
audio/questions/bai-18/10.mp3
```

Các file này vẫn là **audio gốc**, chỉ cắt theo ranh giới âm thanh; website không tạo giọng mới và không dùng TTS.

Nếu sau này có MP3 riêng cho từng câu, có thể upload chúng; file upload sẽ được ưu tiên trước audio bundled.

## Dữ liệu

`data/hsk3-data.xlsx` là nguồn nội dung câu hỏi. Website giữ nguyên nội dung trong Excel.

## Chạy local

```bash
python3 -m http.server 8080
```

Sau đó mở:

```text
http://localhost:8080
```

## GitHub Pages

Đẩy toàn bộ thư mục dự án lên repository, sau đó bật GitHub Pages từ branch `main` và thư mục `/`.

## Không TTS

Project không sử dụng `speechSynthesis`, `SpeechSynthesisUtterance` hoặc bất kỳ API tạo giọng đọc máy nào.

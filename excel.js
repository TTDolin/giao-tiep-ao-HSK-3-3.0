/**
 * excel.js
 * ------------------------------------------------------------------
 * Duy nhất chịu trách nhiệm: ĐỌC file Excel bằng SheetJS (xlsx).
 * Không xử lý audio. Không xử lý UI. Không tạo/sửa nội dung câu.
 *
 * Excel là nguồn dữ liệu nội dung DUY NHẤT.
 * Mỗi Sheet = 1 bài học. Cột: Speaker | Nội dung | Nghỉ
 * ------------------------------------------------------------------
 */

const ExcelReader = (() => {

  /**
   * Chuẩn hoá giá trị Speaker về 1 trong 3 nhãn hợp lệ.
   * Không được tự "đoán" - chỉ chuẩn hoá khoảng trắng/hoa-thường.
   */
  function normalizeSpeaker(raw) {
    const v = String(raw || '').trim();
    const lower = v.toLowerCase();
    if (lower === 'nữ' || lower === 'nu') return 'Nữ';
    if (lower === 'nam') return 'Nam';
    if (lower === 'học viên' || lower === 'hoc vien' || lower === 'họcviên') return 'Học viên';
    // Giá trị lạ: giữ nguyên nhưng đánh dấu để app.js có thể cảnh báo.
    return v;
  }

  /**
   * Cột "Nghỉ" có thể là số (7) hoặc chuỗi ("7 giây").
   * Chỉ trích xuất đúng con số đã có trong Excel, không tự đặt mặc định.
   * Trả về null nếu ô trống / không đọc được số -> app.js sẽ tự báo lỗi,
   * KHÔNG được tự gán 7 giây cho mọi câu.
   */
  function parseRestSeconds(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw === 'number' && !isNaN(raw)) return raw;
    const match = String(raw).match(/[\d.]+/);
    if (!match) return null;
    const n = parseFloat(match[0]);
    return isNaN(n) ? null : n;
  }

  /**
   * Đọc 1 file Excel (File object từ <input type="file">) và trả về:
   * {
   *   lessons: [
   *     {
   *       id: 'bai-1',            // slug dùng để map thư mục audio
   *       name: 'Bài 1',          // tên Sheet gốc, hiển thị nguyên văn
   *       lessonNumber: 1,        // số bài trích từ tên sheet (nếu có)
   *       sentences: [
   *         { index: 1, speaker: 'Nữ', content: '...', restSeconds: 7 }
   *       ]
   *     }
   *   ]
   * }
   */
  function readFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Không có file Excel nào được chọn.'));
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Không thể đọc file Excel. File có thể bị hỏng.'));

      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });

          if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
            return reject(new Error('File Excel không có Sheet nào.'));
          }

          const lessons = workbook.SheetNames.map((sheetName) => {
            const sheet = workbook.Sheets[sheetName];
            // defval: '' để không mất hàng có ô trống ở cột Nghỉ
            const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });

            // Hàng đầu tiên là header (Speaker | Nội dung | Nghỉ) -> bỏ qua.
            const dataRows = rows.slice(1);

            const sentences = [];
            let idx = 0;
            dataRows.forEach((row) => {
              const speakerRaw = row[0];
              const contentRaw = row[1];
              const restRaw = row[2];

              // Bỏ qua hàng hoàn toàn trống (không có speaker lẫn nội dung)
              const speakerEmpty = speakerRaw === undefined || speakerRaw === null || String(speakerRaw).trim() === '';
              const contentEmpty = contentRaw === undefined || contentRaw === null || String(contentRaw).trim() === '';
              if (speakerEmpty && contentEmpty) return;

              idx += 1;
              sentences.push({
                index: idx,
                speaker: normalizeSpeaker(speakerRaw),
                speakerRaw: String(speakerRaw || '').trim(),
                content: String(contentRaw || '').trim(), // đúng nguyên văn Excel, không sửa
                restSeconds: parseRestSeconds(restRaw),
                restRaw: restRaw,
              });
            });

            // Trích số bài từ tên sheet, ví dụ "Bài 12" -> 12 (chỉ để map audio,
            // KHÔNG dùng để đổi tên hiển thị - tên hiển thị luôn là sheetName gốc).
            const numMatch = sheetName.match(/(\d+)/);
            const lessonNumber = numMatch ? parseInt(numMatch[1], 10) : null;
            const id = lessonNumber !== null ? `bai-${lessonNumber}` : slugify(sheetName);

            return {
              id,
              name: sheetName, // hiển thị nguyên văn tên Sheet, không hard-code
              lessonNumber,
              sentences,
            };
          }).filter((lesson) => lesson.sentences.length > 0);

          if (lessons.length === 0) {
            return reject(new Error('Không tìm thấy dữ liệu câu hợp lệ trong file Excel.'));
          }

          resolve({ lessons, fileName: file.name });
        } catch (err) {
          reject(new Error('Lỗi khi phân tích file Excel: ' + err.message));
        }
      };

      reader.readAsArrayBuffer(file);
    });
  }

  function slugify(str) {
    return String(str)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  return { readFile };
})();

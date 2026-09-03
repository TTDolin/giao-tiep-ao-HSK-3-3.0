/**
 * flashcard.js
 * ------------------------------------------------------------------
 * Duy nhất chịu trách nhiệm: hiển thị & lật flashcard.
 * Không chứa logic audio. Không chứa logic countdown.
 * Chỉ hiển thị đúng nguyên văn cột "Nội dung" từ Excel ở mặt sau.
 * ------------------------------------------------------------------
 */

const Flashcard = (() => {
  let els = {};
  let isFlipped = false;
  let currentSentence = null;

  function init(elements) {
    els = elements; // { card, frontLabel, frontHint, backText, cardInner }
    els.card.addEventListener('click', toggle);
    els.card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  }

  /**
   * Nạp câu mới. LUÔN reset về mặt trước (không giữ trạng thái lật của câu trước).
   */
  function setSentence(sentence, indexDisplay) {
    currentSentence = sentence;
    isFlipped = false;
    els.card.classList.remove('is-flipped');

    const isStudent = sentence.speaker === 'Học viên';

    els.frontLabel.textContent = `CÂU ${String(indexDisplay).padStart(2, '0')}`;
    els.frontHint.innerHTML = isStudent
      ? '🎤 Đến lượt bạn trả lời<br><span class="flip-hint">▶ Nhấn để lật thẻ</span>'
      : '▶ Nhấn để lật thẻ';

    // Đúng NGUYÊN VĂN nội dung Excel, không sửa, không thêm pinyin/dịch.
    els.backText.textContent = sentence.content;
    els.backLabel.textContent = `CÂU ${String(indexDisplay).padStart(2, '0')} · ${sentence.speaker}`;
  }

  function toggle() {
    isFlipped = !isFlipped;
    els.card.classList.toggle('is-flipped', isFlipped);
  }

  function reset() {
    isFlipped = false;
    els.card.classList.remove('is-flipped');
  }

  function setPlayingEffect(on) {
    els.card.classList.toggle('is-playing', !!on);
  }

  function setWaitingEffect(on) {
    els.card.classList.toggle('is-waiting', !!on);
  }

  function setErrorEffect(on) {
    els.card.classList.toggle('is-error', !!on);
  }

  return { init, setSentence, toggle, reset, setPlayingEffect, setWaitingEffect, setErrorEffect };
})();

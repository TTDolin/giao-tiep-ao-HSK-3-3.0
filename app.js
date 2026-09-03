/**
 * app.js
 * ------------------------------------------------------------------
 * Khởi tạo app, chọn bài, chọn câu, điều khiển flashcard/countdown/
 * progress, kết nối Excel + MP3 + player.
 *
 * Trạng thái mỗi câu: IDLE -> PLAYING -> WAITING -> (NEXT)
 *            hoặc:     IDLE -> WAITING -> (NEXT)   [câu Học viên]
 * PAUSED có thể xảy ra từ PLAYING hoặc WAITING.
 * ------------------------------------------------------------------
 */

(() => {
  'use strict';

  // ----------------------- STATE -----------------------
  let lessonsData = [];          // mảng lesson từ Excel
  let currentLessonIndex = null;
  let currentSentenceIndex = 0;
  let sentenceState = 'IDLE';    // IDLE | PLAYING | WAITING | PAUSED | FINISHED
  let pausedFrom = null;         // 'audio' | 'countdown'
  let sessionRunning = false;    // đã bấm Bắt đầu hay chưa

  let countdownTimer = null;
  let countdownRemaining = 0;
  // THỜI GIAN CHỜ CỐ ĐỊNH SAU MỖI CÂU HỎI
  const ANSWER_WAIT_SECONDS = 7;
  let flowToken = 0;

  let playbackRate = 1;
  let volume = 1;

  // lưu các cảnh báo thiếu audio đã gặp: key "bai-x" -> Set thông tin
  const missingAudioLog = new Map();

  // ----------------------- DOM -----------------------
  const el = {};

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    cacheDom();
    wireEvents();
    Flashcard.init({
      card: el.flashcard,
      frontLabel: el.frontLabel,
      frontHint: el.frontHint,
      backText: el.backText,
      backLabel: el.backLabel,
    });
    tryLoadDefaultExcel();
  }

  function cacheDom() {
    el.setupToggle = document.getElementById('setup-toggle');
    el.setupBody = document.getElementById('setup-body');

    el.excelInput = document.getElementById('excel-input');
    el.excelStatus = document.getElementById('excel-status');
    el.mp3FolderInput = document.getElementById('mp3-folder-input');
    el.mp3FilesInput = document.getElementById('mp3-files-input');
    el.mp3Status = document.getElementById('mp3-status');
    el.missingAudioBox = document.getElementById('missing-audio-box');

    el.lessonListSection = document.getElementById('lesson-list-section');
    el.lessonGrid = document.getElementById('lesson-grid');
    el.lessonEmptyHint = document.getElementById('lesson-empty-hint');

    el.setupPanel = document.getElementById('setup-panel');
    el.practiceSection = document.getElementById('practice-section');
    el.backToList = document.getElementById('back-to-list');
    el.currentLessonName = document.getElementById('current-lesson-name');

    el.progressFill = document.getElementById('progress-fill');
    el.progressLabel = document.getElementById('progress-label');

    el.flashcard = document.getElementById('flashcard');
    el.frontLabel = document.getElementById('front-label');
    el.frontHint = document.getElementById('front-hint');
    el.backLabel = document.getElementById('back-label');
    el.backText = document.getElementById('back-text');

    el.statusLine = document.getElementById('status-line');
    el.countdownWrap = document.getElementById('countdown-wrap');
    el.countdownNumber = document.getElementById('countdown-number');

    el.btnStart = document.getElementById('btn-start');
    el.btnPause = document.getElementById('btn-pause');
    el.btnPrev = document.getElementById('btn-prev');
    el.btnNext = document.getElementById('btn-next');
    el.btnReplay = document.getElementById('btn-replay');
    el.btnStop = document.getElementById('btn-stop');

    el.speedOptions = document.getElementById('speed-options');
    el.volumeSlider = document.getElementById('volume-slider');
  }

  function wireEvents() {
    el.setupToggle.addEventListener('click', () => {
      const expanded = el.setupToggle.getAttribute('aria-expanded') === 'true';
      el.setupToggle.setAttribute('aria-expanded', String(!expanded));
      el.setupBody.hidden = expanded;
    });

    el.excelInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) handleExcelFile(file);
    });

    el.mp3FolderInput.addEventListener('change', (e) => handleMp3Files(e.target.files));
    el.mp3FilesInput.addEventListener('change', (e) => handleMp3Files(e.target.files));

    el.backToList.addEventListener('click', backToList);

    el.btnStart.addEventListener('click', onStartClick);
    el.btnPause.addEventListener('click', onPauseClick);
    el.btnPrev.addEventListener('click', () => changeSentence(-1));
    el.btnNext.addEventListener('click', () => changeSentence(1));
    el.btnReplay.addEventListener('click', onReplayClick);
    el.btnStop.addEventListener('click', onStopClick);

    el.speedOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-rate]');
      if (!btn) return;
      playbackRate = parseFloat(btn.dataset.rate);
      AudioManager.setPlaybackRate(playbackRate);
      [...el.speedOptions.children].forEach((b) => b.classList.toggle('active', b === btn));
    });

    el.volumeSlider.addEventListener('input', (e) => {
      volume = Number(e.target.value) / 100;
      AudioManager.setVolume(volume);
    });
  }

  // ----------------------- NẠP DỮ LIỆU MẶC ĐỊNH -----------------------

  async function tryLoadDefaultExcel() {
    try {
      const res = await fetch('data/hsk3-data.xlsx');
      if (!res.ok) throw new Error('not found');
      const blob = await res.blob();
      blob.name = 'hsk3-data.xlsx';
      const result = await ExcelReader.readFile(blob);
      setLessonsData(result, true);
    } catch (err) {
      // Không có file mặc định (vd: mở bằng file:// hoặc chưa deploy) -> chờ người dùng upload.
      el.excelStatus.textContent = 'Chưa có dữ liệu. Hãy chọn file Excel để bắt đầu.';
    }
  }

  // ----------------------- EXCEL -----------------------

  async function handleExcelFile(file) {
    el.excelStatus.textContent = 'Đang đọc file Excel...';
    el.excelStatus.className = 'setup-status';
    try {
      const result = await ExcelReader.readFile(file);
      setLessonsData(result, false);
    } catch (err) {
      el.excelStatus.textContent = '❌ ' + err.message;
      el.excelStatus.className = 'setup-status err';
    }
  }

  function setLessonsData(result, isDefault) {
    lessonsData = result.lessons;
    el.excelStatus.textContent = `✅ Đã nạp ${lessonsData.length} bài học${isDefault ? ' (dữ liệu mặc định)' : ` từ "${result.fileName}"`}.`;
    el.excelStatus.className = 'setup-status ok';
    renderLessonGrid();
    // Dữ liệu mới -> huỷ trạng thái luyện tập hiện tại (nếu có)
    backToList();
    missingAudioLog.clear();
    renderMissingAudioBox();
  }

  function renderLessonGrid() {
    el.lessonGrid.innerHTML = '';
    if (!lessonsData.length) {
      el.lessonEmptyHint.hidden = false;
      return;
    }
    el.lessonEmptyHint.hidden = true;
    lessonsData.forEach((lesson, idx) => {
      const card = document.createElement('button');
      card.className = 'lesson-card';
      card.innerHTML = `${escapeHtml(lesson.name)}<span class="count">${lesson.sentences.length} câu</span>`;
      card.addEventListener('click', () => openLesson(idx));
      el.lessonGrid.appendChild(card);
    });
  }

  // ----------------------- MP3 -----------------------

  function handleMp3Files(fileList) {
    if (!fileList || !fileList.length) return;
    const registered = AudioManager.registerUploadedFiles(fileList);
    const mp3Count = registered.length;
    if (mp3Count === 0) {
      el.mp3Status.textContent = '❌ Không tìm thấy file .mp3 nào trong lựa chọn.';
      el.mp3Status.className = 'setup-status err';
      return;
    }
    el.mp3Status.textContent = `✅ Đã nạp ${mp3Count} file MP3. Hệ thống sẽ ưu tiên dùng các file này.`;
    el.mp3Status.className = 'setup-status ok';
    missingAudioLog.clear();
    renderMissingAudioBox();
  }

  // ----------------------- ĐIỀU HƯỚNG BÀI / CÂU -----------------------

  function openLesson(index) {
    currentLessonIndex = index;
    sessionRunning = false;
    el.lessonListSection.hidden = true;
    el.setupPanel.hidden = true;
    el.practiceSection.hidden = false;
    el.currentLessonName.textContent = lessonsData[index].name;
    loadSentence(0, { autoStart: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function backToList() {
    stopAllTimersAndAudio();
    currentLessonIndex = null;
    sessionRunning = false;
    el.practiceSection.hidden = true;
    el.lessonListSection.hidden = false;
    el.setupPanel.hidden = false;
  }

  function getCurrentLesson() { return lessonsData[currentLessonIndex]; }
  function getCurrentSentence() {
    const lesson = getCurrentLesson();
    return lesson ? lesson.sentences[currentSentenceIndex] : null;
  }

  function loadSentence(idx, { autoStart = false } = {}) {
    flowToken += 1;
    stopAllTimersAndAudio();
    currentSentenceIndex = idx;
    const lesson = getCurrentLesson();
    const sentence = lesson.sentences[idx];

    Flashcard.setSentence(sentence, sentence.index);
    Flashcard.setPlayingEffect(false);
    Flashcard.setWaitingEffect(false);
    Flashcard.setErrorEffect(false);

    updateProgress();
    sentenceState = 'IDLE';
    pausedFrom = null;
    el.countdownWrap.hidden = true;

    el.statusLine.textContent = sentence.speaker === 'Học viên'
      ? 'Câu này là lượt trả lời của bạn.'
      : 'Nhấn ▶ Bắt đầu để nghe.';

    setControlsRunningState(false);

    if (autoStart) runCurrentSentence();
  }

  function updateProgress() {
    const lesson = getCurrentLesson();
    const total = lesson.sentences.length;
    const current = currentSentenceIndex + 1;
    el.progressFill.style.width = `${(current / total) * 100}%`;
    el.progressLabel.textContent = `Câu ${current} / ${total}`;
  }

  function changeSentence(delta) {
    const lesson = getCurrentLesson();
    if (!lesson) return;
    let next = currentSentenceIndex + delta;
    if (next < 0) next = 0;
    if (next > lesson.sentences.length - 1) next = lesson.sentences.length - 1;
    if (next === currentSentenceIndex) return;
    loadSentence(next, { autoStart: sessionRunning });
  }

  // ----------------------- LUỒNG CHẠY CÂU -----------------------

  function runCurrentSentence() {
    const lesson = getCurrentLesson();
    const sentence = getCurrentSentence();
    if (!sentence) return;

    setControlsRunningState(true);

    if (sentence.speaker === 'Học viên') {
      sentenceState = 'WAITING';
      el.statusLine.textContent = '🎤 Đến lượt bạn trả lời';
      Flashcard.setWaitingEffect(true);
      startCountdown(ANSWER_WAIT_SECONDS, flowToken);
      return;
    }

    playAudioPhase(lesson, sentence);
  }

  function playAudioPhase(lesson, sentence) {
    const resolved = AudioManager.resolveSource(lesson, sentence);

    if (resolved.mode === 'missing') {
      logMissingAudio(lesson, sentence, 'Không tìm thấy file audio nào cho bài này.');
      Flashcard.setErrorEffect(true);
      el.statusLine.textContent = '⚠ Không tìm thấy audio cho câu này — chuyển sang chờ.';
      afterAudioPhase(sentence, flowToken);
      return;
    }

    if (resolved.mode === 'lesson-shared-skip') {
      el.statusLine.textContent = `🎧 ${resolved.reason}`;
      afterAudioPhase(sentence);
      return;
    }

    // per-sentence hoặc lesson-shared-first: thực sự phát file
    sentenceState = 'PLAYING';
    Flashcard.setPlayingEffect(true);
    Flashcard.setErrorEffect(false);
    el.statusLine.textContent = '🔊 Đang phát audio...';

    AudioManager.play(resolved.src, {
      playbackRate,
      volume,
      onPlay: () => {
        if (resolved.mode === 'lesson-shared-first') {
          AudioManager.markLessonStatus(lesson.id, 'available');
        }
      },
      onEnded: () => {
        Flashcard.setPlayingEffect(false);
        afterAudioPhase(sentence, flowToken);
      },
      onError: () => {
        Flashcard.setPlayingEffect(false);
        if (resolved.mode === 'lesson-shared-first') {
          AudioManager.markLessonStatus(lesson.id, 'missing');
        }
        logMissingAudio(lesson, sentence, `Không tải được file: ${resolved.src}`);
        Flashcard.setErrorEffect(true);
        el.statusLine.textContent = '⚠ Không tìm thấy file MP3 cho câu này.';
        afterAudioPhase(sentence);
      },
    });
  }

  function afterAudioPhase(sentence, token) {
    sentenceState = 'WAITING';
    Flashcard.setWaitingEffect(true);
    if (sentence.speaker !== 'Học viên') {
      // giữ nguyên statusLine nếu vừa có cảnh báo; nếu không thì thông báo chờ
      if (!el.statusLine.textContent.startsWith('⚠') && !el.statusLine.textContent.startsWith('🎧')) {
        el.statusLine.textContent = '⏳ Bạn có 7 giây để trả lời...';
      }
    }
    startCountdown(ANSWER_WAIT_SECONDS, token);
  }

  // ----------------------- COUNTDOWN -----------------------
  // Luôn chờ ĐÚNG 7 giây sau khi audio của câu hỏi kết thúc.
  // Không lấy thời gian từ Excel để tránh việc website chạy liền các câu.

  function startCountdown(seconds = ANSWER_WAIT_SECONDS, token = flowToken) {
    clearCountdownTimer();

    if (seconds === null || seconds === undefined || isNaN(seconds)) {
      // Không được tự đặt thời gian mặc định. Báo cho người dùng và dừng lại chờ thao tác thủ công.
      el.countdownWrap.hidden = true;
      Flashcard.setWaitingEffect(false);
      el.statusLine.textContent = '⚠ Thiếu giá trị "Nghỉ" trong Excel cho câu này — bấm ⏭ để tiếp tục.';
      sentenceState = 'FINISHED';
      return;
    }

    countdownRemaining = Math.max(1, Math.ceil(seconds));
    el.countdownWrap.hidden = false;
    el.countdownNumber.textContent = countdownRemaining;
    sentenceState = 'WAITING';

    const startedAt = Date.now();
    countdownTimer = setInterval(() => {
      // Bỏ qua callback cũ nếu học viên đã chuyển câu / dừng / replay.
      if (token !== flowToken) {
        clearCountdownTimer();
        return;
      }

      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      countdownRemaining = Math.max(0, Math.ceil(seconds - elapsed));
      el.countdownNumber.textContent = countdownRemaining;

      if (elapsed >= seconds) {
        clearCountdownTimer();
        el.countdownWrap.hidden = true;
        Flashcard.setWaitingEffect(false);
        goToNextAuto();
      }
    }, 100);
  }

  function clearCountdownTimer() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function goToNextAuto() {
    const lesson = getCurrentLesson();
    const nextIdx = currentSentenceIndex + 1;
    if (nextIdx < lesson.sentences.length) {
      loadSentence(nextIdx, { autoStart: true });
    } else {
      sentenceState = 'FINISHED';
      sessionRunning = false;
      el.statusLine.textContent = '🎉 Hoàn thành bài học! Nhấn ▶ để học lại.';
      setControlsRunningState(false);
    }
  }

  // ----------------------- ĐIỀU KHIỂN -----------------------

  function onStartClick() {
    if (currentLessonIndex === null) return;

    if (sentenceState === 'PAUSED') {
      resumeCurrent();
      return;
    }

    if (sentenceState === 'FINISHED' && currentSentenceIndex === getCurrentLesson().sentences.length - 1) {
      // Vừa hoàn thành cả bài -> học lại từ đầu
      loadSentence(0, { autoStart: false });
    }

    sessionRunning = true;
    runCurrentSentence();
  }

  function onPauseClick() {
    if (sentenceState === 'PLAYING') {
      AudioManager.pause();
      pausedFrom = 'audio';
      sentenceState = 'PAUSED';
      el.statusLine.textContent = '⏸ Đã tạm dừng audio.';
      setControlsRunningState(true, true);
    } else if (sentenceState === 'WAITING') {
      clearCountdownTimer();
      pausedFrom = 'countdown';
      sentenceState = 'PAUSED';
      el.statusLine.textContent = '⏸ Đã tạm dừng đếm giờ.';
      setControlsRunningState(true, true);
    }
  }

  function resumeCurrent() {
    if (pausedFrom === 'audio') {
      AudioManager.resume();
      sentenceState = 'PLAYING';
      el.statusLine.textContent = '🔊 Đang phát audio...';
    } else if (pausedFrom === 'countdown') {
      sentenceState = 'WAITING';
      el.countdownWrap.hidden = false;
      const resumedAt = Date.now();
      const remainingAtResume = countdownRemaining;
      const resumeToken = flowToken;
      countdownTimer = setInterval(() => {
        if (resumeToken !== flowToken) {
          clearCountdownTimer();
          return;
        }
        const elapsed = Math.floor((Date.now() - resumedAt) / 1000);
        countdownRemaining = Math.max(0, remainingAtResume - elapsed);
        el.countdownNumber.textContent = countdownRemaining;
        if (elapsed >= remainingAtResume) {
          clearCountdownTimer();
          el.countdownWrap.hidden = true;
          Flashcard.setWaitingEffect(false);
          goToNextAuto();
        }
      }, 100);
    }
    pausedFrom = null;
    setControlsRunningState(true, false);
  }

  function onReplayClick() {
    const lesson = getCurrentLesson();
    const sentence = getCurrentSentence();
    if (!sentence) return;
    clearCountdownTimer();
    AudioManager.stop();
    el.countdownWrap.hidden = true;
    Flashcard.setWaitingEffect(false);
    Flashcard.setPlayingEffect(false);

    if (sentence.speaker === 'Học viên') {
      sentenceState = 'WAITING';
      el.statusLine.textContent = '🎤 Đến lượt bạn trả lời (đọc lại thời gian)';
      Flashcard.setWaitingEffect(true);
      startCountdown(ANSWER_WAIT_SECONDS, flowToken);
    } else {
      sessionRunning = true;
      playAudioPhase(lesson, sentence);
    }
  }

  function onStopClick() {
    stopAllTimersAndAudio();
    sentenceState = 'IDLE';
    sessionRunning = false;
    Flashcard.setPlayingEffect(false);
    Flashcard.setWaitingEffect(false);
    el.countdownWrap.hidden = true;
    el.statusLine.textContent = 'Đã dừng. Nhấn ▶ để bắt đầu lại.';
    setControlsRunningState(false);
  }

  function stopAllTimersAndAudio() {
    flowToken += 1;
    clearCountdownTimer();
    AudioManager.stop();
  }

  function setControlsRunningState(isRunning, isPaused = false) {
    el.btnStart.hidden = isRunning && !isPaused;
    el.btnPause.hidden = !isRunning || isPaused;
  }

  // ----------------------- CẢNH BÁO THIẾU AUDIO -----------------------

  function logMissingAudio(lesson, sentence, detail) {
    const key = lesson.id;
    if (!missingAudioLog.has(key)) missingAudioLog.set(key, new Map());
    const lessonMap = missingAudioLog.get(key);
    lessonMap.set(sentence.index, detail);
    renderMissingAudioBox();
  }

  function renderMissingAudioBox() {
    if (missingAudioLog.size === 0) {
      el.missingAudioBox.hidden = true;
      el.missingAudioBox.textContent = '';
      return;
    }
    const lines = ['⚠ Một số file âm thanh bị thiếu:'];
    missingAudioLog.forEach((sentMap, lessonId) => {
      const lesson = lessonsData.find((l) => l.id === lessonId);
      const label = lesson ? lesson.name : lessonId;
      lines.push(`\n${label}`);
      sentMap.forEach((detail, sentenceIndex) => {
        lines.push(`  Câu ${String(sentenceIndex).padStart(2, '0')} → ${detail}`);
      });
    });
    lines.push('\nVui lòng bổ sung file MP3 rồi chọn lại ở mục "🎵 File MP3" phía trên. Hệ thống KHÔNG dùng giọng đọc máy (TTS) thay thế.');
    el.missingAudioBox.textContent = lines.join('\n');
    el.missingAudioBox.hidden = false;
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

})();

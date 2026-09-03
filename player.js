/**
 * player.js
 * Tiếng Trung Dolin — phát ĐÚNG file MP3 câu hỏi.
 *
 * QUY TẮC:
 * 1. Ưu tiên file MP3 riêng do người dùng upload cho từng câu.
 * 2. Nếu không có, dùng file đã tách sẵn trong audio/questions/bai-N/01.mp3...
 * 3. TUYỆT ĐỐI không dùng TTS / speechSynthesis.
 *
 * Luồng luyện tập:
 *   phát 1 câu hỏi -> audio kết thúc -> app đếm đúng 7 giây -> tự sang câu tiếp theo.
 */

const AudioManager = (() => {
  const uploadedRegistry = new Map();
  let currentAudio = null;

  function stripDiacritics(str) {
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  function normalizeKey(str) {
    return stripDiacritics(str).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function registerUploadedFiles(fileList) {
    const registered = [];
    Array.from(fileList || []).forEach((file) => {
      if (!/\.mp3$/i.test(file.name)) return;
      const url = URL.createObjectURL(file);
      const relPath = file.webkitRelativePath || file.name;
      [file.name, relPath].forEach((key) => {
        uploadedRegistry.set(normalizeKey(key), { url, name: file.name, relPath });
      });
      registered.push({ name: file.name, relPath });
    });
    return registered;
  }

  function clearUploadedFiles() {
    uploadedRegistry.forEach((v) => URL.revokeObjectURL(v.url));
    uploadedRegistry.clear();
  }

  function lookup(key) {
    return uploadedRegistry.get(normalizeKey(key)) || null;
  }

  function resolveUploadedSentence(lesson, sentence) {
    const L = lesson.lessonNumber;
    const pad = String(sentence.index).padStart(2, '0');
    const candidates = [
      `${lesson.id}/${pad}.mp3`,
      `${lesson.id}-${pad}.mp3`,
      `${lesson.id}_${pad}.mp3`,
      `bai${L}-${pad}.mp3`,
      `bai${L}_${pad}.mp3`,
      `bai${L}/${pad}.mp3`,
      `bai-${L}/${pad}.mp3`,
      `${pad}.mp3`,
    ];
    for (const c of candidates) {
      const hit = lookup(c);
      if (hit) return hit.url;
    }
    return null;
  }

  function bundledSentencePath(lesson, sentence) {
    const L = lesson.lessonNumber;
    const pad = String(sentence.index).padStart(2, '0');
    return `audio/questions/bai-${L}/${pad}.mp3`;
  }

  function resolveSource(lesson, sentence) {
    const uploaded = resolveUploadedSentence(lesson, sentence);
    if (uploaded) {
      return { mode: 'per-sentence-upload', src: uploaded, reason: 'File MP3 riêng của câu.' };
    }

    if (lesson.lessonNumber !== null && lesson.lessonNumber !== undefined) {
      return {
        mode: 'bundled-per-sentence',
        src: bundledSentencePath(lesson, sentence),
        reason: 'Audio câu hỏi đã được tách từ file MP3 gốc của bài.'
      };
    }

    return { mode: 'missing', src: null, reason: 'Không xác định được số bài để tìm audio.' };
  }

  function play(src, { playbackRate = 1, volume = 1, onPlay, onEnded, onError } = {}) {
    stop();

    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.playbackRate = playbackRate;
    audio.volume = volume;
    currentAudio = audio;

    audio.addEventListener('playing', () => onPlay && onPlay(audio), { once: true });
    audio.addEventListener('ended', () => onEnded && onEnded(audio), { once: true });
    audio.addEventListener('error', () => onError && onError(audio, audio.error), { once: true });

    const p = audio.play();
    if (p && p.catch) {
      p.catch((err) => onError && onError(audio, err));
    }
    return audio;
  }

  function pause() {
    if (currentAudio && !currentAudio.paused) currentAudio.pause();
  }

  function resume() {
    if (currentAudio && currentAudio.paused) {
      const p = currentAudio.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  function stop() {
    if (currentAudio) {
      currentAudio.pause();
      try { currentAudio.currentTime = 0; } catch (_) {}
      currentAudio = null;
    }
  }

  function isPlaying() {
    return !!(currentAudio && !currentAudio.paused && !currentAudio.ended);
  }

  function setVolume(v) {
    if (currentAudio) currentAudio.volume = v;
  }

  function setPlaybackRate(r) {
    if (currentAudio) currentAudio.playbackRate = r;
  }

  function getCurrentAudio() {
    return currentAudio;
  }

  return {
    registerUploadedFiles,
    clearUploadedFiles,
    resolveSource,
    play,
    pause,
    resume,
    stop,
    isPlaying,
    setVolume,
    setPlaybackRate,
    getCurrentAudio
  };
})();

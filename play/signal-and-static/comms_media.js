// Which files of the speakers exist (written by tools/qa/comms_media_sync.cjs). Nothing else is ever requested.
(function (root) {
  'use strict';
  const M = { files: {
    "mycelia": {
      "poster": "assets/comms/mycelia_poster.jpg?v=2",
      "chip": "assets/comms/mycelia_chip.jpg?v=2",
      "idle": "assets/comms/mycelia_idle.mp4?v=2",
      "talk": "assets/comms/mycelia_talk.mp4?v=2"
    },
    "archon": {
      "poster": "assets/comms/archon_poster.jpg",
      "chip": "assets/comms/archon_chip.jpg",
      "idle": "assets/comms/archon_idle.mp4",
      "talk": "assets/comms/archon_talk.mp4"
    },
    "abyssal": {
      "poster": "assets/comms/abyssal_poster.jpg",
      "chip": "assets/comms/abyssal_chip.jpg",
      "idle": "assets/comms/abyssal_idle.mp4",
      "talk": "assets/comms/abyssal_talk.mp4"
    },
    "null": {
      "poster": "assets/comms/null_poster.jpg",
      "chip": "assets/comms/null_chip.jpg",
      "idle": "assets/comms/null_idle.mp4",
      "talk": "assets/comms/null_talk.mp4"
    },
    "vex": {
      "poster": "assets/comms/vex_poster.jpg?v=2",
      "chip": "assets/comms/vex_chip.jpg?v=2",
      "idle": "assets/comms/vex_idle.mp4?v=2",
      "talk": "assets/comms/vex_talk.mp4?v=2"
    },
    "static": {
      "poster": "assets/comms/static_poster.jpg",
      "chip": "assets/comms/static_chip.jpg",
      "idle": "assets/comms/static_idle.mp4",
      "talk": "assets/comms/static_talk.mp4"
    },
    "wren": {
      "poster": "assets/comms/wren_poster.jpg",
      "chip": "assets/comms/wren_chip.jpg",
      "idle": "assets/comms/wren_idle.mp4",
      "talk": "assets/comms/wren_talk.mp4"
    },
    "pike": {
      "poster": "assets/comms/pike_poster.jpg",
      "chip": "assets/comms/pike_chip.jpg",
      "idle": "assets/comms/pike_idle.mp4",
      "talk": "assets/comms/pike_talk.mp4"
    },
    "doc": {
      "poster": "assets/comms/doc_poster.jpg",
      "chip": "assets/comms/doc_chip.jpg",
      "idle": "assets/comms/doc_idle.mp4",
      "talk": "assets/comms/doc_talk.mp4"
    },
    "brandt": {
      "poster": "assets/comms/brandt_poster.jpg",
      "chip": "assets/comms/brandt_chip.jpg",
      "idle": "assets/comms/brandt_idle.mp4",
      "talk": "assets/comms/brandt_talk.mp4"
    },
    "caret": {
      "poster": "assets/comms/caret_poster.jpg",
      "chip": "assets/comms/caret_chip.jpg",
      "idle": "assets/comms/caret_idle.mp4",
      "talk": "assets/comms/caret_talk.mp4"
    }
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
  if (root) root.SNS_COMMS_MEDIA = M;
})(typeof window !== 'undefined' ? window : null);

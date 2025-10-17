var mongoose = require('mongoose');

//Define a schema
var Schema = mongoose.Schema;

var watchHistory = new Schema({
  userId: {
    type: String,
    required: true,
  },
  videoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Video',
    required: true,
  },
  roomId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Room',
    required: true,
  },
  watchDuration: {
    type: Number, // in seconds
    default: 0,
  },
  completed: {
    type: Boolean,
    default: false,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
  },
  watchedAt: {
    type: Date,
    default: Date.now,
  },
});

// Index for faster queries
watchHistory.index({ userId: 1, videoId: 1 });
watchHistory.index({ roomId: 1 });

var WatchHistory = mongoose.model('WatchHistory', watchHistory);

module.exports = WatchHistory;

var mongoose = require('mongoose');

//Define a schema
var Schema = mongoose.Schema;

var videoMetadata = new Schema({
  videoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Video',
    required: true,
    unique: true,
  },
  title: String,
  description: String,
  genres: [String],
  tags: [String],
  duration: Number, // in seconds
  language: String,
  totalViews: {
    type: Number,
    default: 0,
  },
  averageRating: {
    type: Number,
    default: 0,
  },
  totalRatings: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Index for search
videoMetadata.index({ tags: 1, genres: 1 });

var VideoMetadata = mongoose.model('VideoMetadata', videoMetadata);

module.exports = VideoMetadata;

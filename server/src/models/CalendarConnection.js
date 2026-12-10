const { Schema, model } = require('mongoose');

const connection = new Schema({
  _id: { type: Schema.Types.ObjectId, ref: 'User' },
  encryptedToken: { type: String, required: true, select: false },
}, { timestamps: true });

const oauthState = new Schema({
  _id: String,
  user: { type: Schema.Types.ObjectId, required: true },
  verifier: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

module.exports = {
  CalendarConnection: model('CalendarConnection', connection),
  CalendarOAuthState: model('CalendarOAuthState', oauthState),
};

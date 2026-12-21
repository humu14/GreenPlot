const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Email is invalid'],
    },
    password: { type: String, required: [true, 'Password is required'], minlength: 6, select: false },
    area: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '', maxlength: 250, select: false },
    role: { type: String, enum: ['gardener', 'coordinator', 'admin'], default: 'gardener' },
    suspended: { type: Boolean, default: false },
    gardenMemberships: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Garden' }],
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function matchPassword(plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);

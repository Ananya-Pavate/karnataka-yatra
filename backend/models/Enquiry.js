// ==============================================================================
// Enquiry & Newsletter Subscriber Model
// ==============================================================================
const mongoose = require('mongoose');

const enquirySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['contact', 'stay_enquiry', 'newsletter'],
      default: 'contact',
    },
    resort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
    },
    resortName: { type: String, trim: true, default: '' },
    name: { type: String, trim: true, default: '' },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, default: '' },
    message: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['new', 'replied', 'resolved'],
      default: 'new',
    },
    repliedAt: { type: Date },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Enquiry', enquirySchema);

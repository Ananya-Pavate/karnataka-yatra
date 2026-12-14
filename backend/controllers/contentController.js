// ==============================================================================
// Public Content Controller
// Serves Tour Packages, Travel Blogs, Festival Calendar, Contact Enquiries,
// and Newsletter Signups.
// ==============================================================================
const Package = require('../models/Package');
const Blog = require('../models/Blog');
const Festival = require('../models/Festival');
const Enquiry = require('../models/Enquiry');
const Resort = require('../models/Resort');
const notificationService = require('../services/notificationService');
const { AppError } = require('../middleware/errorHandler');
const { calculateTripBudget } = require('../utils/tripBudgetCalculator');

const listPackages = async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.region) filter.region = req.query.region;
    if (req.query.featured === 'true') filter.isFeatured = true;
    const packages = await Package.find(filter).sort({ isFeatured: -1, durationDays: 1 }).lean();
    res.status(200).json({ success: true, packages });
  } catch (error) {
    next(error);
  }
};

const getPackageBySlug = async (req, res, next) => {
  try {
    const pkg = await Package.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!pkg) return next(new AppError('Tour package not found.', 404));
    res.status(200).json({ success: true, package: pkg });
  } catch (error) {
    next(error);
  }
};

const listBlogs = async (req, res, next) => {
  try {
    const filter = { isPublished: true };
    if (req.query.region) filter.region = req.query.region;
    const blogs = await Blog.find(filter).sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, blogs });
  } catch (error) {
    next(error);
  }
};

const listFestivals = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.region) filter.region = req.query.region;
    if (req.query.month) filter.month = req.query.month;
    const festivals = await Festival.find(filter).sort({ monthOrder: 1, name: 1 }).lean();
    res.status(200).json({ success: true, festivals });
  } catch (error) {
    next(error);
  }
};

const submitContactEnquiry = async (req, res, next) => {
  try {
    const { name, email, phone, subject, message, resortId, resortName } = req.body;
    let resortDoc = null;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(String(resortId || ''));
    if (isObjectId) {
      resortDoc = await Resort.findById(resortId).select('name district region').lean();
    }
    const isStayEnquiry = Boolean(resortDoc || resortId || resortName);

    const enquiry = await Enquiry.create({
      type: isStayEnquiry ? 'stay_enquiry' : 'contact',
      resort: resortDoc?._id || undefined,
      resortName: resortDoc?.name || resortName || '',
      name,
      email,
      phone,
      subject:
        subject ||
        (isStayEnquiry ? `Stay Enquiry: ${resortDoc?.name || resortName}` : ''),
      message,
    });

    await notificationService.notifyEnquiryReceived(enquiry, resortDoc);

    res.status(201).json({
      success: true,
      message: isStayEnquiry
        ? 'Your enquiry has been received! We sent a confirmation to your email and our team will follow up shortly.'
        : 'Thank you! Your enquiry has been received and confirmed. Our Karnataka travel desk will reply soon.',
      enquiry,
    });
  } catch (error) {
    next(error);
  }
};

const subscribeNewsletter = async (req, res, next) => {
  try {
    const { email } = req.body;
    const existing = await Enquiry.findOne({ type: 'newsletter', email: email.toLowerCase() });
    if (existing) {
      return res.status(200).json({
        success: true,
        message: 'You are already subscribed to One State Many Worlds updates!',
      });
    }
    await Enquiry.create({
      type: 'newsletter',
      email,
      subject: 'Newsletter Subscription',
      status: 'resolved',
    });
    res.status(201).json({
      success: true,
      message: 'Subscribed! Expect seasonal Karnataka travel inspiration in your inbox.',
    });
  } catch (error) {
    next(error);
  }
};

const estimateTripBudget = (req, res, next) => {
  try {
    const source = req.method === 'POST' ? req.body : req.query;
    const travellersRaw = source.travellers !== undefined ? source.travellers : source.travelers;
    const estimate = calculateTripBudget({
      travellers: travellersRaw !== undefined ? Number(travellersRaw) : 1,
      days: source.days !== undefined ? Number(source.days) : 3,
      tier: source.tier || source.budgetTier || 'mid-range',
      transportMode: source.transportMode || source.transport || 'shared_cab',
      destinationName: source.destinationName || source.destination || 'Karnataka',
    });

    res.status(200).json({
      success: true,
      estimate,
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return next(new AppError(error.message, 400));
    }
    next(error);
  }
};

module.exports = {
  listPackages,
  getPackageBySlug,
  listBlogs,
  listFestivals,
  submitContactEnquiry,
  subscribeNewsletter,
  estimateTripBudget,
};

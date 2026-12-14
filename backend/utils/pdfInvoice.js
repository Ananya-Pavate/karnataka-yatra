// ==============================================================================
// PDF Booking Confirmation & Tax Invoice Generator (PDFKit)
// Produces an in-memory PDF Buffer attached to confirmation emails and
// downloadable via GET /api/bookings/:id/invoice.
// ==============================================================================
const PDFDocument = require('pdfkit');

const formatDate = (date) => {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const formatInr = (amount) => `INR ${Number(amount || 0).toLocaleString('en-IN')}`;

/**
 * Generate a PDF invoice buffer for a confirmed/pay-at-property booking.
 */
const generateBookingInvoicePdf = ({ booking, resort, room, payment }) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Warm Karnataka-inspired header bar (Hampi stone & Mysore gold)
      doc.rect(0, 0, doc.page.width, 96).fill('#3E2723');
      doc.fillColor('#F5C451').fontSize(22).font('Helvetica-Bold').text('ONE STATE MANY WORLDS', 48, 28);
      doc
        .fillColor('#F5EFE6')
        .fontSize(10)
        .font('Helvetica')
        .text('Discover Karnataka — Official Booking Confirmation & Tax Invoice', 48, 58);

      doc.fillColor('#1F2937').moveDown(3);

      // Booking Reference & Date Row
      const topY = 120;
      doc.fontSize(11).font('Helvetica-Bold').text('BOOKING REFERENCE', 48, topY);
      doc.fontSize(16).fillColor('#8B4513').text(booking.bookingCode, 48, topY + 16);

      doc.fillColor('#1F2937').fontSize(10).font('Helvetica-Bold').text('BOOKING STATUS', 320, topY);
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(String(booking.status).toUpperCase(), 320, topY + 16);

      doc
        .fontSize(9)
        .fillColor('#6B7280')
        .text(`Issued On: ${formatDate(new Date())}`, 320, topY + 34);

      // Divider
      doc.moveTo(48, 178).lineTo(547, 178).strokeColor('#E5E7EB').stroke();

      // Guest & Stay Details
      const infoY = 194;
      doc.fillColor('#3E2723').fontSize(11).font('Helvetica-Bold').text('GUEST DETAILS', 48, infoY);
      doc
        .fillColor('#1F2937')
        .fontSize(10)
        .font('Helvetica')
        .text(`Name: ${booking.guestDetails?.name || 'Guest'}`, 48, infoY + 18)
        .text(`Email: ${booking.guestDetails?.email || '—'}`, 48, infoY + 34)
        .text(`Phone: ${booking.guestDetails?.phone || '—'}`, 48, infoY + 50)
        .text(`Guests: ${booking.guestsCount} | Rooms: ${booking.roomsBooked}`, 48, infoY + 66);

      doc.fillColor('#3E2723').fontSize(11).font('Helvetica-Bold').text('PROPERTY & STAY', 300, infoY);
      doc
        .fillColor('#1F2937')
        .fontSize(10)
        .font('Helvetica')
        .text(resort?.name || 'Karnataka Resort', 300, infoY + 18, { width: 245 })
        .text(`${resort?.district || ''}, ${resort?.region || 'Karnataka'}`, 300, infoY + 34)
        .text(`Room: ${room?.name || 'Standard Room'} (${room?.roomType || ''})`, 300, infoY + 50)
        .text(
          `Check-in: ${formatDate(booking.checkInDate)}  |  Check-out: ${formatDate(booking.checkOutDate)} (${booking.nights} night${booking.nights > 1 ? 's' : ''})`,
          300,
          infoY + 66,
          { width: 245 }
        );

      // Pricing Breakdown Table
      const tableY = 305;
      doc.rect(48, tableY, 499, 24).fill('#F5EFE6');
      doc
        .fillColor('#3E2723')
        .fontSize(10)
        .font('Helvetica-Bold')
        .text('DESCRIPTION', 58, tableY + 7)
        .text('AMOUNT', 450, tableY + 7, { width: 85, align: 'right' });

      const pb = booking.priceBreakdown || {};
      const hasPrice = pb.totalAmount != null;
      const rows = hasPrice
        ? [
            [
              `${room?.name || 'Requested stay'} × ${booking.roomsBooked} room(s) × ${booking.nights} night(s) @ ${formatInr(pb.pricePerNight)}`,
              formatInr(pb.roomSubtotal),
            ],
            [`GST & Hospitality Taxes (${pb.taxPercent}%)`, formatInr(pb.taxes)],
          ]
        : [[`${room?.name || 'Requested stay'} × ${booking.roomsBooked} room(s) × ${booking.nights} night(s)`, 'Pending quote']];

      let cursorY = tableY + 34;
      doc.font('Helvetica').fillColor('#1F2937').fontSize(10);
      for (const [label, val] of rows) {
        doc.text(label, 58, cursorY, { width: 370 });
        doc.text(val, 450, cursorY, { width: 85, align: 'right' });
        cursorY += 24;
      }

      doc.moveTo(48, cursorY + 4).lineTo(547, cursorY + 4).strokeColor('#D1D5DB').stroke();
      cursorY += 16;

      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#3E2723')
        .text('TOTAL PAYABLE', 58, cursorY)
        .text(hasPrice ? formatInr(pb.totalAmount) : 'Confirmed on approval', 430, cursorY, {
          width: 105,
          align: 'right',
        });

      // Payment Summary Box
      cursorY += 42;
      doc.rect(48, cursorY, 499, 64).fill('#F9FAFB').strokeColor('#E5E7EB').stroke();
      doc
        .fillColor('#3E2723')
        .fontSize(10)
        .font('Helvetica-Bold')
        .text('PAYMENT INFORMATION', 60, cursorY + 12);
      doc
        .fillColor('#374151')
        .font('Helvetica')
        .fontSize(9.5)
        .text(
          `Method: ${String(payment?.method || booking.paymentMethod || 'UPI').toUpperCase()}   |   Payment Status: ${String(payment?.status || 'SUCCESS').replace(/_/g, ' ').toUpperCase()}`,
          60,
          cursorY + 30
        )
        .text(
          `Transaction / Order Ref: ${payment?.razorpayPaymentId || payment?.razorpayOrderId || (booking.paymentMethod === 'pay_at_property' ? 'Pay at Property' : booking.bookingCode)}`,
          60,
          cursorY + 45
        );

      // Cancellation Policy & Footer
      cursorY += 90;
      doc.fillColor('#6B7280').fontSize(8.5).font('Helvetica');
      doc.text(
        'Cancellation Policy: Free cancellation up to 48 hours prior to check-in date. Cancellations within 48 hours of check-in are eligible for a 50% refund.',
        48,
        cursorY,
        { width: 499 }
      );
      doc.text(
        'Thank you for exploring Karnataka with One State Many Worlds. Please carry a valid government photo ID at check-in.',
        48,
        cursorY + 30,
        { width: 499 }
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

module.exports = {
  generateBookingInvoicePdf,
};

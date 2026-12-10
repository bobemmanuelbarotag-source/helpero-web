export const supportContact = Object.freeze({
  email: "support@helpero.ph",
  phone: "+63 917 800 4357",
  phoneHref: "+639178004357",
  hours: "Mon–Sat, 8:00 AM – 6:00 PM (Philippine time)",
});

export const faqs = [
  {
    id: "book",
    category: "Bookings",
    question: "How do I book a worker?",
    answer: "Verify your ID, browse verified workers by service category or on the map, check their availability calendar, and choose Book. Your default saved address and the worker's hourly rate pre-fill automatically, and the form calculates your estimated total based on duration.",
  },
  {
    id: "cancel",
    category: "Bookings",
    question: "How do I cancel, reschedule, or counter-offer a booking?",
    answer: "Open the booking in Bookings. Both clients and workers can cancel with a reason (including after acceptance). Before a job starts, clients can edit or reschedule, and either party can send a counter-offer on time, duration, or hourly rate.",
  },
  {
    id: "cash",
    category: "Payments",
    question: "How do payments, estimates, and receipts work?",
    answer: "Choose Cash, GCash, or Bank transfer when booking. HELPERO calculates your estimated total from the hourly rate and duration. Once work finishes, either party can mark payment settled (with a reference number for GCash/Bank transfer) and view, print, or download the service receipt.",
  },
  {
    id: "fees",
    category: "Payments",
    question: "Are there platform fees or extra charges?",
    answer: "HELPERO does not charge hidden booking fees to clients. You pay the agreed hourly rate multiplied by the booked duration directly to the worker. Any extra materials or supplies must be agreed upon beforehand in chat or through a counter-offer.",
  },
  {
    id: "refunds",
    category: "Payments",
    question: "How do refunds work if a booking is cancelled or disputed?",
    answer: "Cancelling before work begins voids any unpaid booking automatically. If you already paid via Cash, GCash, or Bank transfer and work was incomplete or cancelled, open a dispute on the booking using Report a problem or submit a Support ticket with your invoice number and payment reference so our team can assist.",
  },
  {
    id: "hire",
    category: "Tasks",
    question: "How do I post a task and hire workers?",
    answer: "Choose Post a task, pick a category, set how many workers you need (1–10), add optional photos and duration, and publish. Review applicants' profiles, proposed rates, and notes, message them if needed, and hire one or multiple workers.",
  },
  {
    id: "account",
    category: "Account",
    question: "How do I update my profile, switch roles, change password, or export data?",
    answer: "Open Profile and choose Account details to edit your profile, saved addresses, or worker rate, availability, certifications, and portfolio. You can also change your password, export your data (JSON), deactivate or delete your account, and switch or add Client/Worker roles from the header or Profile.",
  },
  {
    id: "verification",
    category: "Safety & Trust",
    question: "How does ID verification work and what does it unlock?",
    answer: "Open ID verification from Profile and upload clear photos of the front and back of a valid government ID plus a selfie. A reviewer inspects your submission and either approves it (marking you Verified) or rejects it with a reason so you can resubmit. Verification is required to book workers, post tasks, message helpers, appear in the worker directory, apply for tasks, and accept bookings.",
  },
  {
    id: "safety",
    category: "Safety & Trust",
    question: "What safety protections does HELPERO provide?",
    answer: "Every active client and worker must pass ID verification before booking or working. Bookings track live status milestones (Confirmed, On the way, Arrived, In progress, Awaiting Confirmation), require client completion confirmation, prevent double-booking, and include in-app block and report tools.",
  },
  {
    id: "disputes",
    category: "Safety & Trust",
    question: "How do booking disputes work?",
    answer: "If work is incomplete, delayed, or doesn't match the agreed terms, open the booking and click Report a problem. Opening a dispute pauses completion and notifies the other party so you can document the issue, resolve it together, or escalate to human support via a Support ticket.",
  },
  {
    id: "report",
    category: "Safety & Trust",
    question: "How do I report a worker, client, message, or abusive review?",
    answer: "In any chat conversation, use the Block or Report buttons in the header to stop contact or flag inappropriate messages. On any review card, click Report to flag abusive or fake reviews. For urgent concerns, submit a Support ticket from Help or contact support@helpero.ph.",
  },
  {
    id: "attachment",
    category: "Messages",
    question: "Do chat attachments and uploaded photos survive a page refresh?",
    answer: "Yes. Chat photos, document attachments (PDF, TXT, CSV, DOC, DOCX), avatars, portfolio photos, task photos, review photos, and ID verification images are all persisted in your browser's IndexedDB storage across reloads.",
  },
];

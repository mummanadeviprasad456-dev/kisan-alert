import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { isValidE164Phone } from '../services/notificationService';
import { writeAuditLog } from '../services/auditLogService';

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_PHONE = process.env.TWILIO_PHONE_NUMBER;

let twilioClient: any = null;

if (TWILIO_SID && TWILIO_AUTH) {
  try {
    const twilio = require('twilio');
    twilioClient = twilio(TWILIO_SID, TWILIO_AUTH);
  } catch (e) {
    console.warn('⚠️  Twilio SDK not available. SMS will be mocked.');
  }
}

export const sendSMS = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { to, message } = req.body;

    if (!to || !message) {
      return res.status(400).json({ error: 'Phone number (to) and message are required' });
    }

    if (!isValidE164Phone(to)) {
      return res.status(400).json({
        success: false,
        delivered: false,
        error: 'Phone number must be in valid E.164 format (e.g., +919876543210).',
      });
    }

    if (!twilioClient || !TWILIO_PHONE) {
      return res.status(503).json({
        success: false,
        delivered: false,
        status: 'unavailable',
        error: 'Twilio SMS credentials are not configured on the server.',
      });
    }

    const result = await twilioClient.messages.create({
      body: message,
      from: TWILIO_PHONE,
      to: to,
    });

    if (req.user?.uid) {
      await writeAuditLog({
        actorUid: req.user.uid,
        actorRole: req.user.role || 'agri_officer',
        action: 'sms.sent',
        resourceType: 'sms',
        resourceId: String(result.sid || 'unknown'),
        metadata: { status: 'sent' },
      });
    }

    res.json({
      success: true,
      mock: false,
      sid: result.sid,
      message: `SMS sent to ${to}`,
    });
  } catch (error: any) {
    console.error('SMS send error:', error.message);
    res.status(500).json({ error: 'Failed to send SMS' });
  }
};

export const sendBulkAlerts = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { phones, alertTitle, alertMessage } = req.body;

    if (!phones || !Array.isArray(phones) || !alertMessage) {
      return res.status(400).json({ error: 'phones (array) and alertMessage are required' });
    }

    const results = [];

    for (const phone of phones) {
      const fullMessage = `🌾 KISAN ALERT: ${alertTitle || 'Advisory'}\n\n${alertMessage}`;

      if (!isValidE164Phone(phone)) {
        results.push({ phone, status: 'failed', delivered: false, reason: 'Invalid E.164 phone format' });
      } else if (!twilioClient || !TWILIO_PHONE) {
        results.push({ phone, status: 'unavailable', delivered: false, reason: 'Twilio credentials missing' });
      } else {
        try {
          const result = await twilioClient.messages.create({
            body: fullMessage,
            from: TWILIO_PHONE,
            to: phone,
          });
          results.push({ phone, status: 'sent', sid: result.sid });
        } catch (e: any) {
          results.push({ phone, status: 'failed', error: e.message });
        }
      }
    }

    if (req.user?.uid) {
      await writeAuditLog({
        actorUid: req.user.uid,
        actorRole: req.user.role || 'agri_officer',
        action: 'sms.bulk_invoked',
        resourceType: 'sms',
        resourceId: 'bulk_batch',
        metadata: {
          recipientCount: phones.length,
          sentCount: results.filter((r) => r.status === 'sent').length,
        },
      });
    }

    res.json({ success: true, results });
  } catch (error: any) {
    console.error('Bulk alert error:', error.message);
    res.status(500).json({ error: 'Failed to send bulk alerts' });
  }
};

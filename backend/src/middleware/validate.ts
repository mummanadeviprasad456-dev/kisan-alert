import { Request, Response, NextFunction } from 'express';

const isPlainObject = (v: unknown): v is Record<string, any> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const parseFiniteNumber = (raw: unknown): number | null => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const reject400 = (res: Response, message: string, field?: string) =>
  res.status(400).json({
    error: message,
    ...(field ? { field } : {}),
  });

export const validateWeatherQuery = (req: Request, res: Response, next: NextFunction) => {
  const { lat, lon } = req.query;
  if (lat !== undefined) {
    const n = parseFiniteNumber(lat);
    if (n === null || n < -90 || n > 90) {
      return reject400(res, 'Latitude must be a valid number between -90 and 90.', 'lat');
    }
  }
  if (lon !== undefined) {
    const n = parseFiniteNumber(lon);
    if (n === null || n < -180 || n > 180) {
      return reject400(res, 'Longitude must be a valid number between -180 and 180.', 'lon');
    }
  }
  if ((lat !== undefined && lon === undefined) || (lat === undefined && lon !== undefined)) {
    return reject400(res, 'Both lat and lon must be provided together.');
  }
  return next();
};

export const validateIrrigationBody = (req: Request, res: Response, next: NextFunction) => {
  if (!isPlainObject(req.body)) {
    return reject400(res, 'Request body must be a JSON object.');
  }
  const { soilMoisture, temp, humidity, acreage, rainfall } = req.body;
  if (soilMoisture !== undefined) {
    const n = parseFiniteNumber(soilMoisture);
    if (n === null || n < 0 || n > 100) {
      return reject400(res, 'soilMoisture must be between 0 and 100.', 'soilMoisture');
    }
  }
  if (temp !== undefined) {
    const n = parseFiniteNumber(temp);
    if (n === null || n < -40 || n > 65) {
      return reject400(res, 'temp must be a valid temperature (-40 to 65 °C).', 'temp');
    }
  }
  if (humidity !== undefined) {
    const n = parseFiniteNumber(humidity);
    if (n === null || n < 0 || n > 100) {
      return reject400(res, 'humidity must be between 0 and 100.', 'humidity');
    }
  }
  if (acreage !== undefined) {
    const n = parseFiniteNumber(acreage);
    if (n === null || n <= 0 || n > 10000) {
      return reject400(res, 'acreage must be a positive number up to 10000.', 'acreage');
    }
  }
  if (rainfall !== undefined) {
    const n = parseFiniteNumber(rainfall);
    if (n === null || n < 0 || n > 2000) {
      return reject400(res, 'rainfall must be between 0 and 2000 mm.', 'rainfall');
    }
  }
  return next();
};

export const validateCropRecommendationBody = (req: Request, res: Response, next: NextFunction) => {
  if (!isPlainObject(req.body)) {
    return reject400(res, 'Request body must be a JSON object.');
  }
  const { nitrogen, phosphorus, potassium, pH, moisture, rainfall, temperature } = req.body;
  const checks: Array<[string, unknown, number, number]> = [
    ['nitrogen', nitrogen, 0, 1000],
    ['phosphorus', phosphorus, 0, 1000],
    ['potassium', potassium, 0, 1000],
    ['pH', pH, 0, 14],
    ['moisture', moisture, 0, 100],
    ['rainfall', rainfall, 0, 5000],
    ['temperature', temperature, -30, 65],
  ];
  for (const [field, val, min, max] of checks) {
    if (val !== undefined && val !== null && val !== '') {
      const n = parseFiniteNumber(val);
      if (n === null || n < min || n > max) {
        return reject400(res, `${field} must be between ${min} and ${max}.`, field);
      }
    }
  }
  return next();
};

export const validateAdvisoryBody = (req: Request, res: Response, next: NextFunction) => {
  if (!isPlainObject(req.body)) {
    return reject400(res, 'Invalid advisory request payload.');
  }
  const query = typeof req.body.query === 'string' ? req.body.query.trim() : '';
  if (!query && !req.file) {
    return reject400(res, 'Please enter a message or attach a supported file.', 'query');
  }
  if (query.length > 4000) {
    return reject400(res, 'Query exceeds the maximum length of 4000 characters.', 'query');
  }
  return next();
};

export const validateSarvamVoiceBody = (req: Request, res: Response, next: NextFunction) => {
  if (req.body && !isPlainObject(req.body)) {
    return reject400(res, 'Invalid voice request payload.');
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const lang = req.body?.language;
  if (!text && !req.file) {
    return reject400(res, 'Provide either an audio recording or a text command.');
  }
  if (text.length > 2000) {
    return reject400(res, 'Voice text command exceeds 2000 characters.', 'text');
  }
  if (lang !== undefined && !['en', 'te', 'hi', 'en-IN', 'te-IN', 'hi-IN'].includes(String(lang))) {
    return reject400(res, 'Unsupported language. Allowed: en, te, hi.', 'language');
  }
  return next();
};

export const validateMarketPricesQuery = (req: Request, res: Response, next: NextFunction) => {
  const lat = parseFiniteNumber(req.query.lat);
  const lon = parseFiniteNumber(req.query.lon);
  if (lat === null || lat < -90 || lat > 90 || lon === null || lon < -180 || lon > 180) {
    return reject400(res, 'Valid lat (-90..90) and lon (-180..180) coordinates are required.');
  }
  if (req.query.acreage !== undefined) {
    const acreage = parseFiniteNumber(req.query.acreage);
    if (acreage === null || acreage <= 0 || acreage > 10000) {
      return reject400(res, 'acreage must be a positive number up to 10000.', 'acreage');
    }
  }
  return next();
};

export const validatePestRiskBody = (req: Request, res: Response, next: NextFunction) => {
  if (!isPlainObject(req.body)) {
    return reject400(res, 'Request body must be a JSON object.');
  }
  if (typeof req.body.crop !== 'string' || !req.body.crop.trim() || req.body.crop.length > 80) {
    return reject400(res, 'A valid crop name is required.', 'crop');
  }
  if (req.body.sowingDate !== undefined && req.body.sowingDate !== '') {
    if (typeof req.body.sowingDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(req.body.sowingDate)) {
      return reject400(res, 'sowingDate must use YYYY-MM-DD format.', 'sowingDate');
    }
  }
  if (req.body.lat !== undefined) {
    const lat = parseFiniteNumber(req.body.lat);
    if (lat === null || lat < -90 || lat > 90) {
      return reject400(res, 'lat must be between -90 and 90.', 'lat');
    }
  }
  if (req.body.lon !== undefined) {
    const lon = parseFiniteNumber(req.body.lon);
    if (lon === null || lon < -180 || lon > 180) {
      return reject400(res, 'lon must be between -180 and 180.', 'lon');
    }
  }
  return next();
};

export const validateAdminRoleUpdate = (req: Request, res: Response, next: NextFunction) => {
  const uid = typeof req.params.uid === 'string' ? req.params.uid.trim() : '';
  if (!uid || uid.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
    return reject400(res, 'Invalid target user UID.', 'uid');
  }
  if (!isPlainObject(req.body)) {
    return reject400(res, 'Request body must be a JSON object.');
  }
  const role = req.body.role;
  if (!['farmer', 'agri_officer', 'expert', 'admin'].includes(String(role))) {
    return reject400(res, 'role must be one of: farmer, agri_officer, expert, admin.', 'role');
  }
  return next();
};

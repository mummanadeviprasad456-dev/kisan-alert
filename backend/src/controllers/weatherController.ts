import { Request, Response } from 'express';
import axios from 'axios';
import { calculateIrrigation } from '../services/irrigationEngine';

const BASE_URL = 'https://api.openweathermap.org/data/2.5';

// Mock weather data for when API key is not available
const getMockWeather = (lat: number, lon: number) => ({
  isDemo: true,
  source: 'demo' as const,
  current: {
    temp: 28 + Math.random() * 8,
    feels_like: 30 + Math.random() * 5,
    humidity: 55 + Math.floor(Math.random() * 30),
    pressure: 1010 + Math.floor(Math.random() * 10),
    wind_speed: 3 + Math.random() * 7,
    description: 'partly cloudy',
    icon: '02d',
    rainfall: Math.random() > 0.6 ? Math.random() * 15 : 0,
    uv_index: 5 + Math.random() * 5,
  },
  forecast: Array.from({ length: 5 }, (_, i) => ({
    date: new Date(Date.now() + (i + 1) * 86400000).toISOString().split('T')[0],
    temp_max: 30 + Math.random() * 8,
    temp_min: 20 + Math.random() * 5,
    humidity: 50 + Math.floor(Math.random() * 35),
    description: ['sunny', 'partly cloudy', 'overcast', 'light rain', 'thunderstorm'][Math.floor(Math.random() * 5)],
    icon: ['01d', '02d', '04d', '10d', '11d'][Math.floor(Math.random() * 5)],
    rain_chance: Math.floor(Math.random() * 100),
  })),
  location: { lat, lon, name: 'Farm Location' },
});

export const getCurrentWeather = async (req: Request, res: Response) => {
  try {
    const { lat, lon } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'lat and lon query parameters are required' });
    }

    const latitude = parseFloat(lat as string);
    const longitude = parseFloat(lon as string);

    const openWeatherApiKey = process.env.OPENWEATHER_API_KEY || '';
    if (!openWeatherApiKey) {
      console.warn('⚠️  No OpenWeather API key. Returning mock data.');
      return res.json(getMockWeather(latitude, longitude));
    }

    const [currentRes, forecastRes] = await Promise.all([
      axios.get(`${BASE_URL}/weather`, {
        params: { lat: latitude, lon: longitude, appid: openWeatherApiKey, units: 'metric' },
      }),
      axios.get(`${BASE_URL}/forecast`, {
        params: { lat: latitude, lon: longitude, appid: openWeatherApiKey, units: 'metric' },
      }),
    ]);

    const current = currentRes.data;
    const forecast = forecastRes.data;
    const timezoneOffsetSec = typeof forecast?.city?.timezone === 'number' ? forecast.city.timezone : 0;

    // Process 5-day forecast into daily summaries using city's local timezone offset
    const dailyMap = new Map<string, any>();
    for (const item of forecast.list) {
      const date = typeof item.dt === 'number'
        ? new Date((item.dt + timezoneOffsetSec) * 1000).toISOString().split('T')[0]
        : item.dt_txt.split(' ')[0];
      if (!dailyMap.has(date)) {
        dailyMap.set(date, {
          date,
          temp_max: item.main.temp_max,
          temp_min: item.main.temp_min,
          humidity: item.main.humidity,
          description: item.weather[0].description,
          icon: item.weather[0].icon,
          rain_chance: item.pop ? Math.round(item.pop * 100) : 0,
        });
      } else {
        const existing = dailyMap.get(date);
        existing.temp_max = Math.max(existing.temp_max, item.main.temp_max);
        existing.temp_min = Math.min(existing.temp_min, item.main.temp_min);
        existing.rain_chance = Math.max(existing.rain_chance, item.pop ? Math.round(item.pop * 100) : 0);
      }
    }

    res.json({
      isDemo: false,
      source: 'openweathermap',
      current: {
        temp: current.main.temp,
        feels_like: current.main.feels_like,
        humidity: current.main.humidity,
        pressure: current.main.pressure,
        wind_speed: current.wind.speed,
        description: current.weather[0].description,
        icon: current.weather[0].icon,
        rainfall: current.rain ? current.rain['1h'] || 0 : 0,
        uv_index: 0, // requires separate UV API call
      },
      forecast: Array.from(dailyMap.values()).slice(0, 5),
      location: {
        lat: latitude,
        lon: longitude,
        name: current.name,
      },
    });
  } catch (error: any) {
    console.error('Weather API error:', error.message);
    res.status(500).json({ error: 'Failed to fetch weather data' });
  }
};

export const getIrrigationAdvice = async (req: Request, res: Response) => {
  try {
    const { soilMoisture, temp, humidity, cropType, growthStage, acreage, rainfall } = req.body;

    const result = calculateIrrigation({
      soilMoisture,
      temp,
      humidity,
      cropType,
      growthStage,
      acreage,
      rainfall,
    });

    // Preserve all legacy response keys so existing frontend features continue working seamlessly,
    // while providing enhanced stage-aware ETc, Kc, and scheduling metrics.
    res.json({
      recommendation: result.recommendation,
      waterNeeded: result.waterNeededMm, // legacy key: waterNeeded
      urgency: result.urgency,
      et0: result.et0,
      currentMoisture: result.currentMoisture,
      optimalMoisture: result.optimalMoisture,
      // Enhanced stage-aware MEDHA metrics:
      cropCoefficientKc: result.cropCoefficientKc,
      etc: result.etc,
      waterNeededMm: result.waterNeededMm,
      totalWaterNeededLiters: result.totalWaterNeededLiters,
      stageInfo: result.stageInfo,
      irrigationSchedule: result.irrigationSchedule,
    });
  } catch (error: any) {
    console.error('Irrigation advice error:', error.message);
    res.status(500).json({ error: 'Failed to generate irrigation advice' });
  }
};

import { Request, Response } from 'express';
import {
  simulateScenario as runScenarioSimulation,
  generateActionAlternatives as runActionAlternatives,
  calculateHarvestTiming as runHarvestTiming,
  ScenarioInput,
  HarvestTimingInput,
} from '../services/scenarioEngine';
import { getGeminiModel } from '../config/gemini';

/**
 * POST /api/ai/harvest-timing
 * Analyzes crop stage, weather forecast, rainfall probability, and market trend
 * to recommend an optimal harvest window with uncertainty warnings.
 */
export const getHarvestTiming = async (req: Request, res: Response) => {
  try {
    const { crop, growthStage, weatherForecast, currentMandiPrice, priceTrend, location } = req.body;

    const input: HarvestTimingInput = {
      cropName: crop,
      growthStage,
      weatherForecast,
      currentMandiPrice,
      priceTrend,
      farmLocation: location,
    };

    // Calculate deterministic base harvest timing
    const deterministicResult = runHarvestTiming(input);

    // Optionally enrich with Gemini if API key is provided
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const model = getGeminiModel();
        const prompt = `You are an expert agronomist and agricultural market timing strategist in India.
Analyze the following harvest timing assessment and provide 2-3 specific agronomic precautions for the farmer.

Crop: ${deterministicResult.crop}
Stage: ${deterministicResult.growthStage}
Maturity Status: ${deterministicResult.maturityStatus}
Recommended Harvest Window: ${deterministicResult.recommendedHarvestWindow}
Weather Risk: ${deterministicResult.weatherRisk.level} (${deterministicResult.weatherRisk.rainRiskDetails})
Market Status: ${deterministicResult.marketOpportunity.status}

Respond in JSON format with:
{
  "expertTakeaway": "1-2 sentence crisp takeaway for the farmer",
  "storageAndPostHarvestTip": "1-2 sentence storage/transport advice"
}`;

        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return res.json({
            ...deterministicResult,
            aiEnrichment: parsed,
          });
        }
      } catch (aiErr: any) {
        console.warn('Gemini enrichment skipped (falling back to deterministic engine):', aiErr.message);
      }
    }

    res.json(deterministicResult);
  } catch (error: any) {
    console.error('Harvest timing controller error:', error.message);
    res.status(500).json({ error: 'Failed to generate harvest timing recommendation' });
  }
};

/**
 * POST /api/ai/action-alternatives
 * Generates 3 distinct actionable strategy packages:
 * 1. MAX YIELD
 * 2. RESOURCE SAVER
 * 3. EARLY MARKET RUSH
 */
export const getActionAlternatives = async (req: Request, res: Response) => {
  try {
    const { crop, growthStage, acreage, totalInputCost, currentMandiPrice, rainfallDeficit } = req.body;

    const result = runActionAlternatives({
      cropName: crop,
      growthStage,
      acreage: acreage ? parseFloat(acreage) : undefined,
      totalInputCost: totalInputCost ? parseFloat(totalInputCost) : undefined,
      currentMandiPrice: currentMandiPrice ? parseFloat(currentMandiPrice) : undefined,
      rainfallDeficit: rainfallDeficit ? parseFloat(rainfallDeficit) : undefined,
    });

    res.json(result);
  } catch (error: any) {
    console.error('Action alternatives controller error:', error.message);
    res.status(500).json({ error: 'Failed to generate action alternatives' });
  }
};

/**
 * POST /api/ai/scenario-simulate
 * Deterministic scenario planning engine calculating impact of rainfall deficit,
 * input/fuel cost shifts, and market price changes across risk bands (Pessimistic, Expected, Optimistic).
 */
export const simulateScenario = async (req: Request, res: Response) => {
  try {
    const {
      crop,
      growthStage,
      acreage,
      rainfallDeficitPct,
      inputCostChangePct,
      marketPriceChangePct,
      baselineYieldQuintals,
      baselinePricePerQuintal,
      baselineInputCost,
      distanceToMandiKm,
    } = req.body;

    const input: ScenarioInput = {
      cropName: crop,
      growthStage,
      acreage: acreage !== undefined ? parseFloat(acreage) : undefined,
      rainfallDeficitPct: rainfallDeficitPct !== undefined ? parseFloat(rainfallDeficitPct) : 0,
      inputCostChangePct: inputCostChangePct !== undefined ? parseFloat(inputCostChangePct) : 0,
      marketPriceChangePct: marketPriceChangePct !== undefined ? parseFloat(marketPriceChangePct) : 0,
      baselineYieldQuintals: baselineYieldQuintals !== undefined ? parseFloat(baselineYieldQuintals) : undefined,
      baselinePricePerQuintal: baselinePricePerQuintal !== undefined ? parseFloat(baselinePricePerQuintal) : undefined,
      baselineInputCost: baselineInputCost !== undefined ? parseFloat(baselineInputCost) : undefined,
      distanceToMandiKm: distanceToMandiKm !== undefined ? parseFloat(distanceToMandiKm) : undefined,
    };

    const result = runScenarioSimulation(input);
    res.json(result);
  } catch (error: any) {
    console.error('Scenario simulation controller error:', error.message);
    res.status(500).json({ error: 'Failed to simulate scenario' });
  }
};

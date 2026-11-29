const { HttpError } = require('../middleware/error');

const moistureLabels = { 1: 'dry', 2: 'moderately moist', 3: 'wet' };

async function identify(photo) {
  const apiKey = process.env.PLANT_ID_API_KEY?.trim();
  if (!apiKey) throw new HttpError(503, 'Plant identification is unavailable until a Plant.id API key is configured');
  let result;
  try {
    const response = await fetch('https://api.plant.id/v3/identification?details=common_names,watering,propagation_methods', {
      method: 'POST',
      headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ images: [`data:${photo.contentType};base64,${photo.data.toString('base64')}`] }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error(`Plant.id returned HTTP ${response.status}`);
    result = (await response.json()).result;
  } catch (error) {
    console.error('Plant.id request failed:', error.message);
    throw new HttpError(502, 'Plant.id could not complete the identification. Try again later.');
  }
  if (result?.is_plant?.binary === false) return [];
  const suggestions = result?.classification?.suggestions;
  if (!Array.isArray(suggestions)) throw new HttpError(502, 'Plant.id returned an unexpected response');

  return suggestions.filter((suggestion) => typeof suggestion?.name === 'string' && suggestion.name.trim()
    && Number.isFinite(suggestion.probability) && suggestion.probability >= 0 && suggestion.probability <= 1)
    .sort((first, second) => second.probability - first.probability)
    .slice(0, 3)
    .map(({ name, probability, details }) => {
      const { min, max } = details?.watering ?? {};
      const methods = Array.isArray(details?.propagation_methods) ? details.propagation_methods.filter((method) => typeof method === 'string') : [];
      const care = [];
      if (typeof min === 'number' && typeof max === 'number' && moistureLabels[min] && moistureLabels[max]) {
        const moisture = min === max ? moistureLabels[min] : `${moistureLabels[min]} to ${moistureLabels[max]}`;
        care.push(`Preferred growing conditions are ${moisture}.`);
      }
      if (methods.length) care.push(`Propagation methods include ${methods.join(', ')}.`);
      return {
        species: name,
        confidence: probability,
        commonNames: Array.isArray(details?.common_names) ? details.common_names.filter((item) => typeof item === 'string').slice(0, 4) : [],
        care,
      };
    });
}

module.exports = { identify };

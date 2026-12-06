// Published stock has used both flat equipment lists and category/item groups.
export function vehicleEquipment(car) {
  const specs = car.specifications || {};
  const extras = car.sourceExtras || {};
  const fields = [car.features, car.equipment, specs.features, specs.equipment, specs.equipmentGroups,
    extras.features, extras.featureList, extras.equipment, extras.equipmentGroups];
  const current = fields.filter(value => value != null);

  const items = new Map();
  const headings = /^(?:please note|audio and communications|drivers? assistance|exterior|illumination|interior|performance|safety and security|valuable features|rare features|added extras):?$/i;
  function add(text) {
    if (typeof text !== 'string') return;
    const label = text.replace(/\u0092/g, '’').trim();
    const key = label.toLowerCase().replace(/\s+/g, ' ');
    if (key && !headings.test(label) && !items.has(key)) items.set(key, label);
  }
  function addList(list) {
    if (!Array.isArray(list)) return;
    for (const entry of list) {
      if (typeof entry === 'string') add(entry);
      else if (Array.isArray(entry?.items)) addList(entry.items);
      else if (entry) add(entry.name ?? entry.label);
    }
  }
  function addSource(value) {
    if (Array.isArray(value)) addList(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(addList);
  }

  current.forEach(addSource);
  const capture = extras.sourceCapture?.equipment;
  if (!current.length || items.size) addSource(capture);
  const saved = extras.prestigeTestEquipment;
  const advert = current.length || capture != null ? null : saved?.advert;
  if (advert) addList(advert.items);
  addList(saved?.sellerDescriptionItems);
  return { items: [...items.values()], recordedAt: advert?.recordedAt ?? null };
}

// English, Filipino and Taglish expressions that share a meaning.
// These are input features. The fitted examples still decide the topic.
const groups = {
  reservation: /\b(?:book(?:ing|ed|s)?|[a-z]*book(?:ing|ed)?|reserv\w*|appointment|iskedyul|itinakda|nakatakda|naitakda|naka schedule|scheduling|schedule)\b/u,
  request: /\b(?:request(?:s|ed|ing)?|kahiling\w*|hiling\w*|hiniling|ipinagawa|nagpagawa|magpagawa|serbisyong pinili|ipinapaayos|pinadala|ipinadala)\b/u,
  progress: /\b(?:status|latest|update|progress|kalagayan|yugto|lagay|balita|tuloy|where things stand|what happened)\b/u,
  response: /\b(?:accept(?:ed|ance)?|i accept|ma accept|approval|approve[ds]?|respond(?:ed)?|repl(?:y|ied)|agreed?|kasagutan|sagot|sumagot|tugon|tugunan|sasagutin|tinanggap|tanggapin|tatanggapin|tatanggaping|confirmation|confirm(?:ed)?|na confirm|kumpirma\w*)\b/u,
  scheduleDetails: /\b(?:what time|what day|what date|which day|kailan|anong oras|anong araw|saang araw|darating|pagpunta|oras at date)\b/u,
  newIncoming: /\b(?:incoming|new request\w*|new job\w*|may bago\w*|mga bagong|may nag\w+ ba|came in|come in|waiting for me|for my approval|my services)\b/u,
  provider: /\b(?:worker|manggagawa|service provider|tagapagbigay|tagagawa)\b/u,
  customer: /\b(?:client|customer|kliyente|kostumer|nagpapagawa|nagpakuha)\b/u,
  arrange: /\b(?:arrange|make a|create a|first time|steps|procedure|process|mag set|magsimula|magsisimula|unang hakbang|proseso|pagkuha|kumuha|magsisimula|napili kong)\b/u,
  withdraw: /\b(?:cancel\w*|cacancel|kanselahin|pagkansela|call off|back out|withdraw|revoke|opt out|paatras|aatras\w*|bawi(?:in)?|babawiin|ipahinto|mapapatigil|ihinto|hindi na matutuloy|ayoko na|ayaw ko nang|don t want|changed my mind|no longer want)\b/u,
  cash: /\b(?:cash|money in person|paper money|physical money|bills|hand over money|salapi\w*|bayad na pera|bayad nang harapan|perang pambayad|bayad sa kamay|pambayad na pera|payment in person|settle in person)\b/u,
  payment: /\b(?:pay\w*|payment|settle|bill|bayad\w*|magbayad|pambayad|ibayad|binayad|ibinayad|singil)\b/u,
  externalPayment: /\b(?:gcash|bank|online banking|transfer\w*|refund\w*|discount|promo|card|electronic\w*|isauli|ibalik|dispute|receipt|sukli)\b/u,
  applicant: /\b(?:applica\w*|applied|nag apply|nag aplay|nag aply|nag ap[l]?lay|aplikante|aplikasyon|nagprisinta|my listing|responded to my listing|nagnais gumawa)\b/u,
  task: /\b(?:posted task|task|listing|my post|job post|ipinaskil|paskil|inilathala|inilagay kong gawain|ipinost)\b/u,
  select: /\b(?:hire|i hire|iha hire|mag hire|choose|select|pick|pipili\w*|piliin|pumili|napili|chosen|ihahire)\b/u,
  profile: /\b(?:profile|account details|account name|personal details|contact details|contact info|phone number|talaan|pangalan|contact number|detalye)\b/u,
  modify: /\b(?:edit|correct|update|replace|alter|change|fix a typo|typo|itama|itatama|palit\w*|magpalit|papalitan|baguhin|babaguhin|i correct)\b/u,
  identity: /\b(?:id|verify|verification|identity|selfie|pagkakilanlan|pagkakakilanlan|patunay|katibayan|katunayan|mapapatunayan|patutunayan)\b/u,
  photo: /\b(?:photo\w*|image\w*|picture\w*|pic|larawan|litrato|preview)\b/u,
  attachment: /\b(?:attach\w*|kalakip|sent image|sent picture|file preview|ipinadalang larawan)\b/u,
  conversation: /\b(?:chat\w*|thread|conversation|message\w*|mensahe|usapan)\b/u,
  missing: /\b(?:missing|disappear\w*|vanish\w*|unavailable|gone|blank|nawala|mawala|hindi na makita|hindi makita|hindi na mabuksan|hindi na bumubukas|stopped showing)\b/u,
  reopen: /\b(?:refresh\w*|reload\w*|reopen\w*|buksan muli|buksan ulit|muling buksan|bumalik ako|opened again)\b/u,
  leak: /\b(?:leak\w*|drip\w*|tagas|tumagas|tumatagas|tulo|tumutulo|bumubulwak|puddle|pooling|seeping)\b/u,
  plumbing: /\b(?:plumb\w*|tubero|pipe\w*|tubo|faucet\w*|gripo|sink\w*|lababo|drain\w*|imburnal|clog\w*|barado\w*|inodoro|toilet\w*|palikuran|basin|poso|water pipe|tub|tap)\b/u,
  water: /\b(?:water|tubig|flood\w*|bumabaha|nagbabaha|napupuno|umaapaw|agos|umaagos)\b/u,
  cleaning: /\b(?:clean\w*|tidy\w*|cleanup|linis\w*|linisin|maglinis|maglilinis|ipalinis|paglilinis|makapaglilinis|pa clean|magpa clean)\b/u,
  cleaningChores: /\b(?:walis\w*|magwalis|pakiwalis|punas\w*|magpunas|magpatulong magpunas|punasan|mop\w*|scrub\w*|sweep\w*|wip\w*|lampaso\w*|lampasuhin|dust\w*|alikabok|maalikabok)\b/u,
  homeRooms: /\b(?:house|home|apartment|flat|condo|kitchen|living room|rooms|sahig|bahay|tirahan|sala|kuwarto|kwarto|kusina|muebles)\b/u,
  babysitting: /\b(?:baby\w*|sitters?|childcare|childminder|caregiver|keep an eye|look after|looking after|take care|magbantay|magbabantay|bantay|tagabantay|mag alaga|mag aalaga|aalaga|tagapag alaga|taga alaga|magpapaalaga|alaga ng bata)\b/u,
  child: /\b(?:child\w*|kids?|daughter|son|sanggol|toddler\w*|preschooler\w*|bata|anak|paslit|bunso|little one|little boy|little girl|year old)\b/u,
  away: /\b(?:shift|while i|while we|habang wala|habang may|habang nasa|habang nagtatrabaho|errands|meeting)\b/u,
  unrelatedTrade: /\b(?:aircon|air conditioner|driv\w*|mechanic\w*|refrigerator|electric\w*|electrical|wiring|saksakan|outlets?|switch|appliance\w*|washing machine|roof|bubong|car\b|sasakyan|motorcycle|mekaniko|bike|bisikleta|gulong|delivery|rider|weld\w*|pet\w*|cat\b|dog\b|birds?|aso|pusa|ibon|computer|laptop|router|wi fi)\b/u,
  accountRecovery: /\b(?:password|otp|passcode|login|log in|sign in|signing in|forgot\w*|nakalimutan|salitang lihim|reset\w*|recover\w*)\b/u,
  unsupportedAction: /\b(?:reschedul\w*|postpone|delay|move the|change the date|change my appointment|ilipat|i move|ibang araw|track\w*|gps|kinalalagyan|map|distance|kilometers?|nearest|cheapest|free right now|available now|dispute|report\w*)\b/u,
  unrelatedTopic: /\b(?:weather|forecast|rain|panahon|basketball|joke|ferry|bus|pamasahe|homwrk|homework|recipe|magluto|tanim|magtanim|movie|episode|botika|gasolina|matematika|larong|school)\b/u,
};

export function conceptsIn(text) {
  return Object.entries(groups).filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}


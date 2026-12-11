import { moreExamples } from "./round-three-examples.js";

// Each row contains original synthetic examples by language: English, Filipino, Taglish.
const groups = {
  "booking.status": [
    "Has my booking been accepted yet?|What is the status of my booking?|When is my booking scheduled?|Did the worker confirm my service request?|Check whether my reservation is confirmed|Where can I see an update on the job I booked?",
    "May balita na ba sa ipinagawa ko?|Tinanggap na ba yung hiling kong serbisyo?|Kailan nakatakda ang ipinagawa kong trabaho?|Nakumpirma na ba ang ipinapaayos ko?|Natapos na ba ang serbisyong ipinakuha ko?|Ano na ang lagay ng ipinagawa ko?",
    "May update na ba sa booking ko?|Kailan yung schedule ng booking ko?|Accepted na ba ng worker yung pinabook ko?|Pending pa rin ba yung request na pinadala ko?|Pa-check ng status ng booking namin|Confirmed na ba yung date ng service ko?",
  ],
  "booking.requests": [
    "Do I have any new booking requests as a worker?|Show incoming requests assigned to me|Are there any pending bookings for me to accept?|Has a client sent me a booking request?|Which new jobs are waiting for my approval?|Check incoming bookings for my worker account",
    "May bagong humiling ba ng serbisyo sa akin?|Sino ang nagpadala ng kahilingan sa akin?|Ano ang mga bagong kahilingang kailangan kong tanggapin?|May nagpapagawa ba sa akin na hinihintay ang sagot ko?|May bagong hiling ba galing sa kliyente?|Alin ang mga kahilingang nakatalaga sa akin?",
    "May booking request ba ako bilang worker?|May nagbook ba sa akin na client?|Patingin ng incoming requests para sa akin|Anong pending na booking ang kailangan kong tanggapin?|May bagong booking na assigned sa akin?|May client bang nag-send ng request sa akin?",
  ],
  "faq.book": [
    "How do I book a worker for the first time?|What are the steps to make a booking?|How can I reserve a service through the directory?|Where do I start to send a booking request?|How do I use the Book button on a worker profile?|Walk me through booking a service",
    "Paano kumuha ng taong gagawa ng serbisyo?|Ano ang mga hakbang para makakuha ng manggagawa?|Paano magpadala ng kahilingan sa napili kong manggagawa?|Saan magsisimula para makakuha ng serbisyo?|Paano magtakda ng araw para sa napili kong tagagawa?|Paano pumili ng manggagawa at humiling ng serbisyo?",
    "Paano ako mag-book ng worker dito?|Anong steps para mag-book ng service?|Pwede paturo kung paano gumawa ng booking?|Saan yung Book button sa worker profile?|Paano mag-send ng booking request mula sa directory?|First time ko mag-book, saan ako magsisimula?",
  ],
  "faq.cancel": [
    "How do I cancel an existing booking?|Can I cancel a pending service request?|I changed my mind and want to cancel the booking|Where is the cancellation option in Bookings?|What are the rules for cancelling a request?|Please cancel my appointment",
    "Paano ko babawiin ang kahilingan ko?|Puwede ko pa bang bawiin ang ipinagawa ko?|Ayaw ko nang ituloy ang nakatakdang serbisyo|Paano ihinto ang hiniling kong serbisyo?|Saan ko makikita ang paraan ng pagkansela?|Nais kong kanselahin ang nakatakdang trabaho",
    "Paano mag-cancel ng booking?|Pwede bang i-cancel yung pending kong request?|Gusto ko nang i-cancel yung appointment ko|Saan yung cancel option sa booking details?|Paano ko babawiin yung booking request?|Ayoko na ituloy yung booking, paano i-cancel?",
  ],
  "faq.cash": [
    "How do I pay in cash for the service?|Can I pay the worker in cash?|When is cash payment due?|How does the cash payment option work?|Do I hand cash to the worker after the job?|Where can I choose cash as the payment method?",
    "Puwede bang magbayad nang salapi?|Kailan ako magbabayad gamit ang pera?|Kanino ibibigay ang bayad na pera?|Paano magbayad nang harapan sa manggagawa?|Puwede bang ibigay nang direkta ang salaping bayad?|Pagkatapos ba ng trabaho ibibigay ang bayad?",
    "Pwede cash ang bayad ko sa worker?|Paano gumagana yung cash payment?|Kailan magbabayad ng cash pagkatapos ng service?|Cash na lang ang payment, okay ba?|Saan pipili ng cash sa payment options?|Ibibigay ko ba yung cash sa worker pagkatapos?",
  ],
  "faq.hire": [
    "How do I hire an applicant for my posted task?|Where do I choose a worker from the applicants?|How can I select someone who applied to my job post?|What happens when I press Hire on a task?|Where do I review people who applied before hiring?|How do I accept an application on my posted task?",
    "Paano pumili sa mga nag-abot ng aplikasyon?|Paano kumuha ng taong nag-aplay sa inilathala kong gawain?|Saan titingnan ang mga nag-aplay bago pumili?|Paano ko tatanggapin ang aplikante para sa gawain?|Ano ang gagawin para mapili ang isang aplikante?|Paano kumuha mula sa mga nagnais gumawa ng inilathala kong trabaho?",
    "Paano mag-hire ng applicant sa task ko?|May mga nag-apply na sa post ko, saan pipili?|Saan pipindutin ang Hire sa posted task?|Paano pumili ng worker mula sa applications?|Paano tanggapin yung applicant na nag-apply sa job post?|Pag nag-hire ako sa list ng applicants, ano ang mangyayari?",
  ],
  "faq.account": [
    "How do I update my profile details?|Where can I change my contact information?|How do I verify my ID on HELPERO?|Can I edit the photo on my account?|Where do I submit ID photos for verification?|How can I correct my name or phone number?",
    "Paano baguhin ang pangalan ko sa talaan?|Saan ko itatama ang numero ng aking telepono?|Paano ko papatunayan ang aking pagkakakilanlan?|Saan isusumite ang mga larawan ng katibayan ng pagkakakilanlan?|Paano palitan ang larawan ng aking sarili sa talaan?|Maaari ko bang baguhin ang aking mga detalye sa talaan?",
    "Paano i-update yung profile ko?|Saan ko papalitan yung photo sa account?|Paano mag-submit ng ID para verified na?|Puwede ba i-edit yung name at contact number?|Saan yung ID verification sa Profile?|Gusto ko baguhin yung details sa account ko",
  ],
  "faq.attachment": [
    "Why did my chat photo disappear after refresh?|Why is the message attachment unavailable?|I reloaded and my picture is missing from chat|Can I still view attached images after refreshing?|Where did the attachment go after reloading the page?|The image in my conversation won't show after a reload",
    "Bakit nawala ang ipinadalang larawan nang muling buksan ang pahina?|Hindi na makita ang litrato sa usapan matapos i-load muli|Saan napunta ang kalakip na larawan sa mensahe?|Bakit walang litratong lumalabas sa dati kong usapan?|Nawala ang kalakip nang ni-reload ko ang pahina|Makikita pa ba ang larawan sa usapan kapag binuksan muli ang pahina?",
    "Bakit nawala yung photo sa chat after refresh?|Attachment unavailable daw yung ipinadala ko|Pag-reload ko, wala na yung image sa message|Normal ba na mawala ang attachment pagkatapos mag-refresh?|Saan napunta yung photo sa conversation pag ni-reload?|Nagre-refresh ako tapos hindi naglo-load yung chat picture",
  ],
  "service.plumbing": [
    "My kitchen sink is clogged and won't drain|Water is leaking from a pipe under my sink|The bathroom faucet keeps dripping|The toilet won't flush and is backing up|I need a plumber to repair a broken water pipe|The shower drain is blocked",
    "Tumutulo ang gripo sa kusina, may makakatulong ba?|May tagas ang tubo ng tubig sa ilalim ng lababo|Barado ang lababo at ayaw bumaba ng tubig|Hindi humuhupa ang tubig sa inodoro|May pumutok na tubo sa banyo namin|Pakiayos ng baradong daluyan ng tubig",
    "Tumutulo yung gripo, kailangan ng plumbing help|May leak sa pipe malapit sa lababo|Barado yung drain sa shower namin|Hindi nagfa-flush yung toilet, sino pwedeng mag-ayos?|Need ko ng tubero para sa faucet na may tagas|Paayos naman ng sink na ayaw mag-drain",
  ],
  "service.house-cleaning": [
    "My apartment is dirty and needs cleaning|I need someone to clean my house|Help me find a cleaner to mop and dust the rooms|Can someone deep clean my home this week?|The house is messy and I need a cleaning service|I need help sweeping and scrubbing my place",
    "Kailangan ko ng maglilinis ng bahay|Marumi ang bahay at kailangan walisan|May puwede bang magpunas at maglampaso ng sahig?|Kailangan linisin nang mabuti ang buong bahay|Maabok ang mga silid at kailangang linisin|Sino ang puwedeng maglinis ng bahay namin?",
    "Need ko ng house cleaning sa bahay|Ang dumi ng apartment, may cleaner ba?|Sino puwedeng mag-deep clean ng bahay?|Pa-clean naman ng mga kuwarto at sahig|Need ko ng service para magwalis at mag-mop ng bahay|Messy yung bahay namin, kailangan ng maglilinis",
  ],
  "service.baby-sitting": [
    "I need a babysitter for my toddler|Can someone look after my child while I'm out?|I need childcare during my shift|Who can watch the kids for a few hours?|Find me someone to take care of my baby|I need someone to supervise my children at home",
    "May puwede bang magbantay ng anak ko?|Kailangan ko ng mag-aalaga sa sanggol|Sino ang puwedeng tumingin sa mga bata habang wala ako?|May magbabantay ba sa bata nang ilang oras?|Kailangan ko ng taga-alaga ng mga anak ko|May makakasama ba ang anak ko habang nasa trabaho ako?",
    "Need ko ng babysitter para sa baby|Sino puwedeng magbantay ng kids habang nasa work ako?|May childcare ba para sa anak ko?|Need ko ng mag-aalaga ng toddler ko mamaya|May pwedeng mag-watch ng bata for a few hours?|Naghahanap ako ng babysitter habang may shift ako",
  ],
};

// Additional synthetic examples cover more vocabulary and neighboring out-of-scope requests.
const additionalGroups = {
  "booking.status": ["Can you tell me where things stand with the visit I arranged?|What's happening with the appointment I requested?|I want to find out the latest on a service reservation","May kasagutan na ba sa ipinagawa ko?|Ano na ang kalagayan ng hiniling kong gawain?|Saang araw itinakda ang pagpunta ng manggagawa sa amin?","Gusto kong malaman kung tuloy ang appointment ko|Nag-yes na ba yung booked kong worker?|Anong oras at date ng naka-schedule kong serbisyo?"],
  "booking.requests": ["Which customers have asked me to work for them?|Any incoming work offers for me to respond to?|I'm a worker. Which requests still need my decision?","May nais bang kumuha sa akin para magserbisyo?|May kliyenteng naghihintay ba ng tugon ko?|Ilan ang mga bagong kahilingang ipinadala sa akin?","May bagong customer bang nag-request ng service ko?|Ano yung mga bagong job request na pwede kong i-accept?|May papasok bang bookings na for my approval?"],
  "faq.book": ["What do I do to arrange a visit with a worker here?|Where can a customer start a new service request?|How do I make an appointment with a service provider?","May napili akong tagapagbigay ng serbisyo, paano magpatala?|Ano ang proseso ng pagkuha ng serbisyo rito?|Paano ako makakakuha ng nakatakdang pagbisita ng manggagawa?","Paano mag-set ng appointment with a worker sa website?|Gustong kumuha ng service, paano magsimula rito?|Ano yung proseso para mag-arrange ng visit galing sa worker?"],
  "faq.cancel": ["Can I call off a service I've already ordered?|I want to back out of the appointment I made|How do I withdraw my request before the service starts?","Maaari ko bang ipahinto ang hinihintay kong trabaho?|Paano ko ipaaalam na hindi na matutuloy ang kahilingan?|Bawiin ko sana ang ipinagawa kong serbisyo","Nagbago isip ko, pwede bang i-withdraw ang booking ko?|Hindi na kailangan yung worker, paano ko ma-cancel?|How to call off yung requested service ko?"],
  "faq.cash": ["Can I settle the bill with physical money instead?|Does the site let me select payment in person?|Do I pay with cash after the worker finishes?","Makatatanggap ba ng bayad sa kamay ang manggagawa?|Pwede bang ipaabot ang perang pambayad pagkatapos?|Salapi sana ang gagamitin ko sa pagbabayad ng serbisyo","Pwede bang in person ko na ibigay yung pera pagkatapos ng trabaho?|Hindi online, gusto ko sanang cash nalang|Paano kung physical money ang gagamitin kong pambayad?"],
  "faq.hire": ["How do I pick one of the people who responded to my listing?|I posted a job. How do I choose an applicant for it?|What do I click to give an applicant the task I listed?","May mga nagprisinta sa gawain ko, paano ko pipiliin ang gagawa?|Paano tanggapin ang sagot ng napili kong manggagawa sa paskil?|May mga aplikante na sa ipinadala kong gawain, paano ako kukuha ng isa?","Paano mag-finalize ng worker mula sa mga nag-submit ng application?|Maraming nag-apply sa ginawa kong listing, paano pipili ng isa?|Saan magko-confirm ng chosen applicant para sa task?"],
  "faq.account": ["Can I correct an old phone number on my profile?|What do I need to submit to prove my identity?|How do I change the personal details on this account?","Puwede ko bang itama ang impormasyong nakalagay sa aking talaan?|Ano ang ipapasa kong patunay para sa pagpapatunay ng pagkakakilanlan?|Nais kong palitan ang nakalagay na litrato at pangalan","Paano i-correct ang phone sa Account details?|Saan ko ilalagay yung selfie at documents for identity verification?|Outdated na yung profile picture ko, paano magpalit?"],
  "faq.attachment": ["My picture stopped showing up when I opened the message thread again|Does the conversation keep files when the page is opened again?|The message is still there, why isn't the attached picture visible?","Naroon pa ang mensahe pero hindi na makita ang kalakip|Matapos isara sandali ang pahina, hindi ko na makita ang litrato sa usapan|Bakit hindi na mabuksan ang naunang ipinadalang larawan?","Nawala yung image preview nung binuksan ko ulit yung chat|Bakit umayaw magpakita yung kalakip na pic pag nirefresh?|Kitang-kita pa yung message pero gone na yung attached file"],
  "service.plumbing": ["Water keeps seeping out of the connection under my basin|The spout won't stop leaking even when it's turned off|I need help with a backed-up drain in the bathroom","Bumubulwak ang tubig sa may dugtungan ng tubo|Ayaw tumigil sa pagtulo ng poso sa labas|Kailangan ng tubero dahil umaapaw ang palikuran","May water na tumatagas sa may koneksyon ng tubo|Paayos yung gripo na hindi nasasara nang maigi|Need ng plumber sa baradong imburnal"],
  "service.house-cleaning": ["Help me tidy up the place and scrub the floors|The flat is dusty and could use a proper cleanup|I'm looking for a person to sweep, mop, and wipe the furniture","Hanap ako ng tutulong sa paglilinis ng aming tirahan|Pakiwalis ang mga kuwarto at punasan ang maalikabok na mesa|Madumi ang mga sahig sa bahay at kailangan lampasuhin","Yung apartment sobrang dusty, need ng cleanup|May service ba na pang-tidy ng bahay at pang-scrub ng sahig?|Gusto ko ng cleaning help sa sala at mga kwarto"],
  "service.baby-sitting": ["I could use a childminder for one afternoon|Is anyone able to mind my toddler while I'm at an appointment?|I want a caregiver to look after my little girl at home","Naghahanap ako ng makakasama ng mga anak ko sa bahay|Magpapaalaga sana ako ng paslit nang ilang sandali|Puwede bang maghanap ng taga-bantay sa maliit kong anak?","May taga-alaga ba ng small children habang wala yung parents?|Hanap ko ay sitter habang may meeting ako|May pwedeng mag-supervise sa anak ko for the afternoon?"],
};
const outsideScope = [
  "en|Can you track the person on a map in real time?",
  "en|Where can I see the bus schedule for tonight?",
  "en|I forgot the password. Can you email me a reset code?",
  "en|How do I reverse a card charge?",
  "en|Can I change an appointment to a different date?",
  "en|I need help fixing a refrigerator",
  "en|Will the electrician accept a debit card?",
  "en|Can I see a worker's private home address?",
  "en|Can you sort people by their price per hour?",
  "en|How do I get a refund after paying?",
  "en|Is there a discount for first-time customers?",
  "en|What happens if my worker arrives late?",
  "en|Find a building contractor to repair my roof",
  "en|I need someone to walk my dog every morning",
  "en|Who can fix the engine of my motorcycle?",
  "fil|Paano ilipat sa ibang araw ang araw ng serbisyo?",
  "fil|Sino ang magpapalit ng panlabas na ilaw?",
  "fil|Saan puwedeng magkumpuni ng sirang kompyuter?",
  "fil|Maaari bang isauli ang ibinayad kong pera?",
  "fil|Sino ang tutulong maglipat ng mabibigat na kahon?",
  "fil|Ano ang magiging lagay ng panahon ngayong gabi?",
  "fil|Nakalimutan ko ang salitang lihim, maaari ba akong humingi ng bago?",
  "fil|Anong serbisyo ang pinakamura sa aming lugar?",
  "fil|Saan pupunta para magbayad ng kuryente?",
  "fil|Ilalakad ko sana ang aso, sino ang puwede?",
  "mix|May mag-aayos ba ng phone screen ko?",
  "mix|Pwede i-reschedule yung booking to another day?",
  "mix|Paano mag-report ng problema sa worker?",
  "mix|Browser support ba meron sa Android?",
  "mix|Saan ko ise-send ang payment via GCash?",
  "mix|May service ba para mag-trim ng lawn?",
  "mix|Na-charge ba yung bank account ko?",
  "mix|Pa-check naman kung available yung pinakamurang worker ngayong minuto",
  "mix|May tumbang puno sa harap, kailangan ng tree cutting",
  "mix|Paano gumawa ng email verification?",
  "mix|Need ko ng magbabantay ng pet this weekend",
  "mix|May extra charge ba kung malayo at may traffic?",
];

const originalExamples = Object.entries(groups).flatMap(([label, rows]) =>
  rows.flatMap((row, index) => row.split("|").map(text => ({
    label, language: ["en", "fil", "mix"][index], text,
  }))),
);

const additionalExamples = Object.entries(additionalGroups).flatMap(([label, rows]) =>
  rows.flatMap((row, index) => row.split("|").map(text => ({
    label, language: ["en", "fil", "mix"][index], text,
  }))),
);
const unsupportedExamples = outsideScope.map(row => ({
  label: null, language: row.slice(0, row.indexOf("|")), text: row.slice(row.indexOf("|") + 1),
}));

export const examples = [...originalExamples, ...additionalExamples, ...unsupportedExamples, ...moreExamples];
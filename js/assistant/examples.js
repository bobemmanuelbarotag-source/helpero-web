// Multilingual synthetic examples (English, Filipino, Taglish) covering all 15 service categories,
// all 12 FAQs, booking queries, direct actions, and human support handoff.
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
  "action.cancel": [
    "Cancel my booking right now|Please cancel my appointment for me|I want to cancel an active booking|Help me cancel my service request|Can you cancel my scheduled booking?|Cancel my upcoming job",
    "Kanselahin mo ang booking ko ngayon|Pakikansela ng nakatakdang serbisyo ko|Gusto ko nang kanselahin ang booking ko|Bawiin mo yung ipinabook kong trabaho",
    "Pa-cancel ng booking ko ngayon|I-cancel mo na yung booking ko|Gusto ko mag-cancel ng active booking ngayon|Pwede mo ba i-cancel yung request ko?",
  ],
  "action.book": [
    "Book a worker right now|Help me book someone now|I want to start a new booking here|Create a booking for me|Book a helper right here",
    "Mag-book ako ng manggagawa ngayon|Tulungan mo akong kumuha ng manggagawa ngayon|Gusto kong gumawa ng bagong booking ngayon",
    "Book mo ako ng worker ngayon|Gusto ko mag-book dito mismo|Start ng bagong booking ngayon|Pa-book ng helper ngayon",
  ],
  "action.post": [
    "Post a task right now|Help me post a new job|Create a task listing here|I want to post a task for workers to apply|Publish a job post now",
    "Magpaskil ng bagong gawain ngayon|Gusto kong maglathala ng trabaho para sa mga manggagawa|Gumawa ng bagong task ngayon",
    "Post ako ng task ngayon|Gusto ko mag-post ng job dito mismo|Gawa tayo ng task post para may mag-apply|Pa-post ng bagong task",
  ],
  "action.support": [
    "Contact support|Talk to a human agent|I need customer support|How do I reach HELPERO support?|Submit a support ticket|Give me the support email or phone number|I need help from a real person",
    "Makipag-ugnayan sa suporta|Gusto kong makausap ang totoong tao|Ano ang numero o email ng HELPERO support?|Magpadala ng support ticket|Kailangan ko ng tulong mula sa tagapamahala",
    "Pwede makausap yung customer support?|May contact number o email ba ang HELPERO?|Gusto ko mag-file ng support ticket|Need ko ng human support agent|Paano mag-contact sa support team?",
  ],
  "faq.book": [
    "How do I book a worker for the first time?|What are the steps to make a booking?|How can I reserve a service through the directory?|Where do I start to send a booking request?|Walk me through booking a service",
    "Paano kumuha ng taong gagawa ng serbisyo?|Ano ang mga hakbang para makakuha ng manggagawa?|Paano magpadala ng kahilingan sa napili kong manggagawa?|Saan magsisimula para makakuha ng serbisyo?",
    "Paano ako mag-book ng worker dito?|Anong steps para mag-book ng service?|Pwede paturo kung paano gumawa ng booking?|First time ko mag-book, saan ako magsisimula?",
  ],
  "faq.cancel": [
    "How do I cancel or reschedule a booking?|What are the rules for cancelling a request?|Can I reschedule my booking or send a counter-offer?|Where is the cancellation option in Bookings?",
    "Paano ko babawiin o ililipat ang nakatakdang serbisyo?|Ano ang patakaran sa pagkansela ng kahilingan?|Puwede bang ilipat ng ibang araw ang booking?",
    "Paano mag-cancel o mag-reschedule ng booking?|Ano yung rules sa cancellation at counter-offer?|Saan yung cancel at reschedule option sa booking details?",
  ],
  "faq.cash": [
    "How do I pay in cash or GCash for the service?|How do payments and receipts work?|Do I hand cash to the worker after the job?|Where can I download my invoice or receipt?",
    "Puwede bang magbayad nang cash o GCash?|Paano gumagana ang bayad at resibo?|Saan makikita ang invoice o resibo pagkatapos ng serbisyo?",
    "Pwede cash o GCash ang bayad sa worker?|Paano gumagana yung payment, estimated total, at receipt?|Saan makikita yung invoice pagkatapos magbayad?",
  ],
  "faq.fees": [
    "Are there platform fees or extra charges?|Does HELPERO charge a booking fee?|Are there hidden fees or service charges?|How much does HELPERO charge to use the platform?|What about extra costs for materials?|Is there a commission or fee to book?",
    "May dagdag bang bayad o singil ang HELPERO?|May nakatagong bayarin ba sa pag-book?|Libre ba ang paggamit ng HELPERO o may komisyon?|Paano ang gastos sa materyales?|May service charge ba sa app?",
    "May platform fee o extra charge ba sa HELPERO?|May hidden fees ba kapag nag-book ng worker?|Magkano ang service fee ng app?|Paano kung may dagdag na gastos sa materials?|Libre ba mag-book o may fee?",
  ],
  "faq.refunds": [
    "How do I get a refund after paying?|Can I request a refund for a cancelled booking?|What is the refund policy if a job is cancelled?|Can I get my money back if the work wasn't finished?|How do refunds work for GCash or cash payments?|I paid already, how do I get a refund?|Will I be refunded if the worker cancels?",
    "Paano makakakuha ng refund o pagsasauli ng bayad?|Maaari bang isauli ang ibinayad kong pera kung nakansela?|Ano ang patakaran sa pagbabalik ng bayad?|Paano maibabalik ang binayad ko?|May refund ba kapag hindi natapos ang trabaho?",
    "Paano mag-request ng refund pag nagbayad na?|May refund ba kapag hindi natapos o na-cancel yung booking?|Pwede bang maibalik yung binayad ko via GCash o cash?|Paano kumuha ng refund after magbayad?|Gusto ko magpa-refund ng binayad ko",
  ],
  "faq.hire": [
    "How do I hire an applicant for my posted task?|Can I hire more than one worker for a task?|Where do I review people who applied before hiring?|What happens when I press Hire on a task?",
    "Paano pumili sa mga nag-abot ng aplikasyon?|Puwede bang kumuha ng higit sa isang manggagawa sa isang task?|Saan titingnan ang mga nag-aplay bago pumili?",
    "Paano mag-hire ng applicant sa task ko?|Pwede ba mag-hire ng multiple workers sa isang posted task?|Paano ko i-review at i-hire yung mga nag-apply?",
  ],
  "faq.account": [
    "How do I update my profile details?|Can I be both a client and a worker on one email?|How do I change my password or export my data?|How do I deactivate or delete my account?",
    "Paano baguhin ang pangalan o detalye sa profile?|Puwede ba akong maging kliyente at manggagawa sa iisang email?|Paano magpalit ng password o mag-delete ng account?",
    "Paano i-update yung profile at saved address ko?|Paano mag-switch ng Client at Worker role?|Saan magpalit ng password, mag-export ng data, o mag-delete ng account?",
  ],
  "faq.verification": [
    "How does ID verification work?|Why do I need to verify my ID?|What does Verified status unlock?|How long does ID review take and what if it is rejected?",
    "Paano gumagana ang ID verification?|Bakit kailangang patunayan ang aking pagkakakilanlan?|Ano ang mabubuksan kapag verified na ang account ko?",
    "Paano magpa-verify ng ID sa HELPERO?|Ano yung naka-lock kapag unverified pa ako?|Paano ina-approve o nire-reject yung ID verification ko?",
  ],
  "faq.safety": [
    "Is HELPERO safe to use?|What safety measures protect clients and workers?|How do you keep households and workers safe?|Are workers background checked or verified?",
    "Ligtas bang gumamit ng HELPERO?|Ano ang mga hakbang para sa kaligtasan ng kliyente at manggagawa?|Paano sinisigurado ang kaligtasan sa bawat booking?",
    "Safe ba mag-book ng worker sa HELPERO?|Anong safety features ang meron para sa clients at workers?|Verified ba lahat ng workers sa directory?",
  ],
  "faq.disputes": [
    "How do booking disputes work?|What if the worker didn't finish the job properly?|How do I open or resolve a dispute?|What happens when I click Report a problem on a booking?",
    "Paano ang proseso ng reklamo o dispute sa booking?|Paano kung hindi maayos o kulang ang ginawang trabaho?|Paano lutasin ang problema sa serbisyo?",
    "Paano mag-file ng dispute sa booking?|Anong gagawin kapag may problema sa trabaho ng worker?|Paano gumagana yung Report a problem sa booking details?",
  ],
  "faq.report": [
    "How do I report a worker or client?|How do I report an abusive review or spam message?|Can I block a user who is harassing me?|Where do I flag inappropriate behavior?",
    "Paano mag-ulat ng masamang asal ng manggagawa o kliyente?|Paano i-block ang nang-aabala sa mensahe?|Paano mag-report ng pekeng o bastos na review?",
    "Paano mag-report ng worker o client?|Paano mag-block at mag-report sa chat?|Paano i-report yung abusive o fake na review?",
  ],
  "faq.attachment": [
    "Do chat photos and files survive a page refresh?|What file types can I attach in chat?|Can I send a PDF or document in messages?|Why did my attachment load after refreshing?",
    "Nananatili ba ang larawan at dokumento sa chat kapag ni-reload?|Anong mga file ang puwedeng ipadala sa mensahe?|Puwede bang magpadala ng PDF sa usapan?",
    "Nagsi-save ba yung chat photo at PDF file after refresh?|Anong file types ang pwede i-attach sa messages?|Pwede ba mag-send ng document o quote sa chat?",
  ],
  "service.house-cleaning": [
    "My house is dirty and needs cleaning|I need someone to clean my apartment|Help me find a cleaner to mop and dust the rooms|Can someone deep clean my home this week?",
    "Kailangan ko ng maglilinis ng bahay|Marumi ang bahay at kailangan walisan at lampasuhin|Sino ang puwedeng maglinis ng bahay namin?",
    "Need ko ng house cleaning sa bahay|Ang dumi ng apartment, may cleaner ba?|Pa-deep clean naman ng mga kuwarto at sahig",
  ],
  "service.electrical-repair": [
    "My outlet sparked and lights stopped working|I need an electrician to fix wiring and circuit breakers|Can someone install a ceiling fan or wall switch?|Power keeps tripping in our bedroom",
    "Walang ilaw at pumutok ang saksakan namin|Kailangan ko ng elektrisyan para sa kable at breaker|Sino ang makakapagkabit ng ilaw at switch?",
    "Need ko ng electrical repair sa bahay|Nag-trip yung breaker at sira yung outlet namin|May electrician ba na pwede mag-ayos ng wiring at ilaw?",
  ],
  "service.plumbing": [
    "My kitchen sink is clogged and won't drain|Water is leaking from a pipe under my sink|The bathroom faucet keeps dripping|The toilet won't flush and I need a plumber",
    "Tumutulo ang gripo sa kusina at may tagas ang tubo|Barado ang lababo at inodoro sa banyo|Kailangan ko ng tubero para sa sirang tubo ng tubig",
    "Tumutulo yung gripo, kailangan ng plumbing help|May leak sa pipe malapit sa lababo|Need ko ng tubero para sa baradong drain at toilet",
  ],
  "service.baby-sitting": [
    "I need a babysitter for my toddler|Can someone look after my child while I'm out?|I need childcare during my shift|Who can watch the kids for a few hours?",
    "May puwede bang magbantay ng anak ko?|Kailangan ko ng mag-aalaga sa sanggol habang nasa trabaho ako|Sino ang puwedeng tumingin sa mga bata?",
    "Need ko ng babysitter para sa baby|Sino puwedeng magbantay ng kids habang nasa work ako?|May childcare ba para sa toddler ko?",
  ],
  "service.pet-sitting": [
    "I need someone to walk my dog and feed my cat|Looking for a pet sitter this weekend|Who can take care of my puppy while I travel?|Need pet care at home",
    "Sino ang puwedeng mag-alaga ng aso at pusa ko habang wala ako?|Ilalakad ko sana ang alagang aso namin|Kailangan ko ng tagapag-alaga ng alagang hayop",
    "Need ko ng pet sitter para sa dog ko this weekend|May magbabantay ba ng pet at magpapakain sa pusa ko?|Hanap ako ng mag-aalaga ng puppy habang out of town ako",
  ],
  "service.carpentry": [
    "I need a carpenter to fix a wooden door and cabinet|Can someone assemble furniture and install wooden shelves?|My table leg broke and needs wood repair",
    "Kailangan ko ng karpintero para ayusin ang kahoy na pinto at kabinet|Sino ang makakagawa ng istante at magkukumpuni ng muwebles?",
    "Need ko ng carpentry service para sa cabinet at pinto|May carpenter ba na pwede mag-assemble ng wooden furniture at shelves?",
  ],
  "service.handyman": [
    "I need a handyman for general home repairs|Can someone mount a TV bracket, fix hinges, and replace a door lock?|Looking for help with odd jobs around the house",
    "Kailangan ko ng kumpunista para sa iba't ibang sira sa bahay|Magpapakabit ako ng bracket at magpapalit ng kandado ng pinto",
    "Need ko ng handyman para sa minor repairs sa bahay|Sino pwede mag-mount ng TV, mag-ayos ng bisagra, at general fixes?",
  ],
  "service.appliance-repair": [
    "My refrigerator stopped cooling and needs repair|The washing machine won't spin|I need an appliance technician to fix my aircon or microwave|My electric fan and stove are broken",
    "Hindi na lumalamig ang refrigerator namin|Ayaw umikot ng washing machine|Kailangan ko ng magkukumpuni ng sirang kasangkapan sa kusina",
    "Sira yung ref at washing machine namin, need ng appliance repair|May technician ba para sa sirang aircon, microwave, o oven?",
  ],
  "service.vehicle-repair": [
    "My car battery died and the engine won't start|I need a home mechanic to check my motorcycle or car|Flat tire and brake tune-up in my garage",
    "Ayaw umandar ng sasakyan at motorsiklo ko|Kailangan ko ng mekaniko para tingnan ang makina at baterya ng kotse",
    "Need ko ng vehicle repair o home mechanic para sa kotse at motor ko|Sira yung battery at gulong sa garahe, may mechanic ba?",
  ],
  "service.gadget-repair": [
    "My phone screen cracked and needs replacement|My laptop won't turn on and needs computer repair|I need tech help fixing a tablet or setting up Wi-Fi",
    "Nabasag ang screen ng cellphone ko|Sira ang laptop at kompyuter ko, kailangan ng mag-aayos|May marunong bang magkumpuni ng gadget?",
    "Need ko ng gadget repair para sa basag na phone screen at sirang laptop|May computer technician ba dito sa HELPERO?",
  ],
  "service.housekeeping": [
    "I need regular housekeeping, laundry, and ironing|Looking for someone to fold clothes, change bedsheets, and organize rooms|Need ongoing household upkeep",
    "Kailangan ko ng tagalaba, tagaplantsa, at taga-ayos ng mga gamit sa bahay|Hanap ako ng katuwang sa araw-araw na gawaing-bahay",
    "Need ko ng housekeeping para sa laundry, pag-organize ng closet, at bedsheets|May available ba for regular household upkeep?",
  ],
  "service.delivery": [
    "I need a personal shopper to buy groceries from the market|Can someone pick up and deliver a parcel across town?|Need help running local errands and pharmacy pickup",
    "Kailangan ko ng mapag-uutusan mamalengke at bumili ng groceries|May makakapaghatid ba ng padala o pakete sa kabilang bayan?",
    "Need ko ng delivery o personal shopper para sa palengke at grocery runs|Sino pwede mag-pick up ng parcel at errands dito?",
  ],
  "service.gardening": [
    "My lawn is overgrown and needs grass cutting|I need a gardener to trim hedges, prune plants, and clean the yard|Looking for landscaping help in our backyard",
    "Mahaba na ang damo sa bakuran at kailangan tabasan|Kailangan ko ng hardinero para maggupit ng halaman at maglinis ng hardin",
    "Need ko ng gardening o landscaping para mag-trim ng lawn at maglinis ng yard|May hardinero ba na pwede mag-prune ng halaman?",
  ],
  "service.welding": [
    "My steel gate hinge broke and needs welding|I need a welder to repair window grilles and metal brackets|Looking for metalwork and iron fence fabrication",
    "Nasira ang bakal na gate at kailangan i-welding|Kailangan ko ng welder para sa rehas ng bintana at bakal na bakod",
    "Need ko ng welding service para sa steel gate at metal grilles namin|May welder ba na pwede mag-repair ng bakal na frame?",
  ],
  "service.pest-control": [
    "We have termites and cockroaches in the kitchen|I need pest control treatment for ants and mosquitoes|Looking for exterminator service for our house",
    "Maraming anay, ipis, at langgam sa bahay namin|Kailangan ko ng pest control o pang-spray laban sa mga peste",
    "Need ko ng pest control dahil maraming anay at ipis sa kusina|May exterminator service ba para sa ants, roaches, at termites?",
  ],
};

const outsideScope = [
  "en|Where can I see the bus schedule for tonight?",
  "en|What will the weather be like next Tuesday?",
  "en|Tell me a joke about robots",
  "en|Who won the basketball game last night?",
  "en|Can you help me solve my calculus homework?",
  "fil|Ano ang magiging lagay ng panahon ngayong gabi?",
  "fil|Saan makakabili ng tiket sa eroplano?",
  "fil|Sino ang nanalo sa laban ng basketball kagabi?",
  "mix|Anong oras magbubukas yung mall bukas?",
  "mix|Pwede mo ba isulat yung essay ko sa school?",
];

const originalExamples = Object.entries(groups).flatMap(([label, rows]) =>
  rows.flatMap((row, index) => row.split("|").map(text => ({
    label, language: ["en", "fil", "mix"][index], text,
  }))),
);

const unsupportedExamples = outsideScope.map(row => ({
  label: null, language: row.slice(0, row.indexOf("|")), text: row.slice(row.indexOf("|") + 1),
}));

export const examples = [...originalExamples, ...unsupportedExamples];

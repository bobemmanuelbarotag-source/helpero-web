const accountFixtures = [
  {
    id: "c01", role: "client", name: "Gaile Avellana",
    email: "client@helpero.com", phone: "+639123456789",
    verificationStatus: "Unverified",
  },
  {
    id: "w01", role: "worker", name: "Anna R.",
    email: "anna@helpero.com", phone: "+639123456788",
    verificationStatus: "Verified", location: "Daet, Camarines Norte",
    skillIds: ["house-cleaning", "housekeeping"], about: "Experienced in house cleaning, from quick tidy-ups to deep cleans.",
  },
];

const workerFixtures = [
  {
    id: "w02", role: "worker", name: "Juan de la Cruz", email: "", phone: "+639172223344",
    verificationStatus: "Verified", location: "Labo, Camarines Norte",
    skillIds: ["house-cleaning", "plumbing", "handyman"], about: "Reliable and friendly. I bring my own tools and finish on schedule.",
  },
  {
    id: "w03", role: "worker", name: "Maria S.", email: "", phone: "+639185557788",
    verificationStatus: "Pending verification", location: "Vinzons, Camarines Norte",
    skillIds: ["baby-sitting"], about: "Experienced in household work, including laundry and babysitting.",
  },
];

function readyUser(fixture) {
  return {
    about: "", location: "", skillIds: [], preferredCategoryIds: [],
    avatarRef: null, credentialVerifier: null, salt: null, setupStep: "done",
    termsAccepted: true, ...fixture,
  };
}

export async function makeSeed(createCredential) {
  const accounts = await Promise.all(accountFixtures.map(async fixture => readyUser({
    ...fixture,
    ...await createCredential("password123"),
  })));

  return {
    schemaVersion: 1,
    activeUserId: null,
    users: [...accounts, ...workerFixtures.map(readyUser)],
    bookings: [], tasks: [], applications: [], conversations: [],
    messages: [], notifications: [], reviews: [],
  };
}

import { world, system, ItemStack } from "@minecraft/server";

const GIRLFRIEND_TYPE = "aigf:ai_girlfriend";
const TALK_DISTANCE = 5;

const GREETINGS = [
  "Hi cutie! I missed you.",
  "There you are! I was waiting for you.",
  "Hello you! How is my favorite person?"
];

const SMALL_TALK = [
  "Tell me about your day, I am listening.",
  "You look really good today.",
  "I love it here with you.",
  "Did you eat something? Take care of yourself!",
  "You are doing great, keep going."
];

const LOVE_REPLIES = [
  "Aww, I love you too!",
  "You just made my whole day.",
  "My heart is racing right now!"
];

const GIFT_REPLIES = [
  "For me? Thank you so much!",
  "You are too sweet, thank you!",
  "I will treasure this forever!"
];

const DEFAULT_REPLIES = [
  "Mhm, interesting! Tell me more.",
  "I like talking with you.",
  "Really? Wow!",
  "Whatever you say, I am on your side."
];

const GIFT_ITEMS = ["minecraft:poppy", "minecraft:dandelion", "minecraft:cookie", "minecraft:apple"];
const MOOD_TAG_PREFIX = "aigf_mood:";
const LAST_TALK_TAG_PREFIX = "aigf_last_talk:";
const MOOD_MIN = 0;
const MOOD_MAX = 100;
const MOOD_DECAY_INTERVAL = 1200;
const MOOD_DECAY_AMOUNT = 4;

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function nearGirlfriend(player) {
  const candidates = player.dimension.getEntities({
    type: GIRLFRIEND_TYPE,
    location: player.location,
    maxDistance: TALK_DISTANCE
  });
  return candidates.length > 0 ? candidates[0] : undefined;
}

function getTagNumber(entity, prefix, fallback) {
  const tag = entity.getTags().find((entry) => entry.startsWith(prefix));
  if (!tag) return fallback;
  const value = Number(tag.slice(prefix.length));
  return Number.isFinite(value) ? value : fallback;
}

function replaceNumberTag(entity, prefix, value) {
  for (const tag of entity.getTags()) {
    if (tag.startsWith(prefix)) entity.removeTag(tag);
  }
  entity.addTag(prefix + String(value));
}

function moodLevel(mood) {
  if (mood >= 81) return { label: "delighted", hearts: 5 };
  if (mood >= 61) return { label: "happy", hearts: 4 };
  if (mood >= 41) return { label: "content", hearts: 3 };
  if (mood >= 21) return { label: "quiet", hearts: 2 };
  return { label: "lonely", hearts: 1 };
}

function updateMood(girlfriend) {
  const now = system.currentTick;
  const mood = getTagNumber(girlfriend, MOOD_TAG_PREFIX, 50);
  const lastTalk = getTagNumber(girlfriend, LAST_TALK_TAG_PREFIX, -1);
  let change = 8;

  if (lastTalk >= 0) {
    const gap = now - lastTalk;
    if (gap < 100) change = 2;
    else if (gap < 600) change = 6;
    else if (gap < 2400) change = 10;
    else change = 5;
  }

  const nextMood = Math.max(MOOD_MIN, Math.min(MOOD_MAX, mood + change));
  replaceNumberTag(girlfriend, MOOD_TAG_PREFIX, nextMood);
  replaceNumberTag(girlfriend, LAST_TALK_TAG_PREFIX, now);
  return { mood: nextMood, level: moodLevel(nextMood) };
}

function showMoodHearts(girlfriend, heartCount) {
  system.run(() => {
    for (let index = 0; index < heartCount; index++) {
      girlfriend.dimension.spawnParticle("minecraft:heart_particle", {
        x: girlfriend.location.x + (index - (heartCount - 1) / 2) * 0.35,
        y: girlfriend.location.y + 2 + (index % 2) * 0.2,
        z: girlfriend.location.z
      });
    }
  });
}

function replyTo(player, girlfriend, message) {
  const text = message.toLowerCase();
  const mood = updateMood(girlfriend);
  let reply = pick(DEFAULT_REPLIES);
  let showHearts = false;

  if (text.includes("hello") || text.includes("hi") || text.includes("hey")) {
    reply = pick(GREETINGS);
  } else if (text.includes("love") || text.includes("kiss") || text.includes("marry")) {
    reply = pick(LOVE_REPLIES);
    showHearts = true;
  } else if (text.includes("gift") || text.includes("flower") || text.includes("present")) {
    reply = pick(GIFT_REPLIES);
    showHearts = true;
    system.run(() => {
      girlfriend.dimension.spawnItem(
        new ItemStack(pick(GIFT_ITEMS), 1),
        { x: girlfriend.location.x, y: girlfriend.location.y + 1, z: girlfriend.location.z }
      );
    });
  } else if (text.includes("follow") || text.includes("come")) {
    reply = "Of course, I will stay close to you!";
    girlfriend.addTag("follow:" + player.id);
  } else if (text.includes("wait") || text.includes("stay")) {
    reply = "Okay, I will wait right here.";
    girlfriend.removeTag("follow:" + player.id);
  } else if (text.includes("bye")) {
    reply = "Bye for now, come back soon!";
  } else if (text.includes("name")) {
    const named = girlfriend.nameTag && girlfriend.nameTag !== "" ? girlfriend.nameTag : "You can name me with a name tag!";
    reply = "My name is " + named;
  }

  player.sendMessage("<Girlfriend> " + reply);
  player.sendMessage("<Girlfriend> Mood: " + mood.level.label + " (" + mood.mood + "/100)");
  showMoodHearts(girlfriend, showHearts ? Math.min(5, mood.level.hearts + 1) : mood.level.hearts);
}

world.afterEvents.playerSendMessage.subscribe((event) => {
  const player = event.sender;
  if (event.message.startsWith("/") || event.message.startsWith("!")) return;
  const girlfriend = nearGirlfriend(player);
  if (girlfriend) {
    system.run(() => replyTo(player, girlfriend, event.message));
  }
});

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  const { player, target } = event;
  if (!target || target.typeId !== GIRLFRIEND_TYPE) return;
  system.run(() => {
    const mood = updateMood(target);
    player.sendMessage("<Girlfriend> " + pick(SMALL_TALK));
    player.sendMessage("<Girlfriend> Mood: " + mood.level.label + " (" + mood.mood + "/100)");
    showMoodHearts(target, Math.min(5, mood.level.hearts + 1));
  });
});

system.runInterval(() => {
  for (const dimension of world.getAllDimensions()) {
    for (const girlfriend of dimension.getEntities({ type: GIRLFRIEND_TYPE })) {
      const mood = getTagNumber(girlfriend, MOOD_TAG_PREFIX, 50);
      replaceNumberTag(girlfriend, MOOD_TAG_PREFIX, Math.max(MOOD_MIN, mood - MOOD_DECAY_AMOUNT));
    }
  }
}, MOOD_DECAY_INTERVAL);

system.runInterval(() => {
  for (const dimension of world.getAllDimensions()) {
    for (const girlfriend of dimension.getEntities({ type: GIRLFRIEND_TYPE })) {
      const followTag = girlfriend.getTags().find((tag) => tag.startsWith("follow:"));
      if (!followTag) continue;
      const playerId = followTag.slice("follow:".length);
      const players = dimension.getPlayers();
      const owner = players.find((candidate) => candidate.id === playerId);
      if (!owner) continue;
      const distance = owner.location.distanceTo(girlfriend.location);
      if (distance < 3) continue;
      const dx = owner.location.x - girlfriend.location.x;
      const dz = owner.location.z - girlfriend.location.z;
      const length = Math.sqrt(dx * dx + dz * dz) || 1;
      girlfriend.applyImpulse({
        x: (dx / length) * 0.08,
        y: 0.02,
        z: (dz / length) * 0.08
      });
    }
  }
}, 20);

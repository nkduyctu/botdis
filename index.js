const http = require('http');
const { Client, GatewayIntentBits } = require('discord.js');

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = '1201932970940702851';
const GENERAL_CHANNELID = '1201942332023525469';
const XP_API_URL = 'https://duyctu.id.vn/bot/xp_api.php';
const API_SECRET = process.env.XP_API_SECRET;

if (!BOT_TOKEN || !API_SECRET) {
  throw new Error('Set DISCORD_BOT_TOKEN and XP_API_SECRET environment variables.');
}

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Petit Planet XP Bot is running!');
}).listen(process.env.PORT || 3000);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

async function sendXpGain(userId, displayName, source, xpAmount, targetChannel = null) {
  try {
    const res = await fetch(XP_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: API_SECRET,
        user_id: userId,
        name: displayName,
        source: source,
        xp: xpAmount
      })
    });
    const data = await res.json();
    if (data && data.ok && data.leveled_up && targetChannel) {
      targetChannel.send(`🎉 <@${userId}> đã lên **Lv.${data.level}**!`).catch(() => {});
    }
  } catch (err) {
    console.error('Lỗi gửi EXP:', err.message);
  }
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild || message.guild.id !== GUILD_ID) return;
  if (message.content.trim().length < 2) return;

  const gain = Math.floor(Math.random() * 11) + 15;
  const name = message.member?.displayName || message.author.globalName || message.author.username;

  await sendXpGain(message.author.id, name, 'chat', gain, message.channel);
});

setInterval(async () => {
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) return;

  const afkChannelId = guild.afkChannelId;
  const generalChannel = guild.channels.cache.get(GENERAL_CHANNELID) || null;

  guild.channels.cache.forEach((channel) => {
    if (!channel.isVoiceBased()) return;
    if (afkChannelId && channel.id === afkChannelId) return;

    const activeHumans = channel.members.filter(
      (m) => !m.user.bot && !m.voice.selfDeaf && !m.voice.serverDeaf
    );

    if (activeHumans.size < 2) return;

    activeHumans.forEach((member) => {
      const name = member.displayName || member.user.globalName || member.user.username;
      sendXpGain(member.id, name, 'voice', 10, generalChannel);
    });
  });
}, 5 * 60 * 1000);

client.once('ready', () => {
  console.log(`Bot EXP đã sẵn sàng: ${client.user.tag}`);
});

client.login(BOT_TOKEN);

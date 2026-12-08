const http = require('http');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const BOT_TOKEN         = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID          = '1201932970940702851';
const GENERAL_CHANNELID = '1201942332023525469';
const XP_API_URL        = 'https://duyctu.id.vn/bot/xp_api.php';
const XP_DATA_URL       = 'https://duyctu.id.vn/bot/xp_data.json';
const API_SECRET        = process.env.XP_API_SECRET;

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

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'bxh') return;

  await interaction.deferReply();

  try {
    const res = await fetch(`${XP_DATA_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const usersMap = raw.users && typeof raw.users === 'object' ? raw.users : raw;

    const list = Object.entries(usersMap)
      .filter(([, u]) => u && typeof u === 'object')
      .map(([id, u]) => ({
        id,
        weekly: Number(u.weekly_xp ?? u.week_xp ?? 0),
        total: Number(u.total_xp ?? u.xp ?? 0),
        level: Number(u.level ?? 0)
      }))
      .filter((u) => u.weekly > 0 || u.total > 0)
      .sort((a, b) => b.weekly - a.weekly || b.total - a.total)
      .slice(0, 10);

    const medals = ['🥇', '🥈', '🥉'];
    const desc = list.length
      ? list
          .map((u, i) => {
            const rank = medals[i] || `**#${i + 1}**`;
            return `${rank} <@${u.id}> — **Lv.${u.level}** ( \`${u.weekly}\` EXP tuần | Tổng \`${u.total}\` )`;
          })
          .join('\n')
      : 'Chưa có dữ liệu tương tác nào trong tuần này!';

    const embed = new EmbedBuilder()
      .setColor(0xf5b041)
      .setTitle('🏆 BẢNG XẾP HẠNG TƯƠNG TÁC TUẦN — XÓM NHỎ VŨ TRỤ')
      .setDescription(desc)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (err) {
    console.error('Lỗi lệnh /bxh:', err.message);
    await interaction.editReply('Không lấy được dữ liệu bảng xếp hạng, thử lại sau vài giây nhé!');
  }
});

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

  const afkChannelId   = guild.afkChannelId;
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

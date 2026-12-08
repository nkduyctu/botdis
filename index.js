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

async function callApi(payload) {
  try {
    const res = await fetch(XP_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: API_SECRET, ...payload })
    });
    return await res.json();
  } catch (err) {
    console.error('Lỗi API:', err.message);
    return null;
  }
}

client.on('guildMemberRemove', async (member) => {
  if (member.guild.id !== GUILD_ID) return;
  await callApi({ action: 'delete', user_id: member.id });
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'bxh') return;

  await interaction.deferReply();

  try {
    await interaction.guild.members.fetch().catch(() => {});
    const res = await fetch(`${XP_DATA_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const usersMap = raw.users && typeof raw.users === 'object' ? raw.users : raw;

    const list = Object.entries(usersMap)
      .filter(([id, u]) => u && typeof u === 'object' && interaction.guild.members.cache.has(id))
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
  const data = await callApi({ user_id: message.author.id, name, source: 'chat', xp: gain });

  if (data && data.ok && data.leveled_up) {
    message.channel.send(`🎉 <@${message.author.id}> đã lên **Lv.${data.level}**!`).catch(() => {});
  }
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

    activeHumans.forEach(async (member) => {
      const name = member.displayName || member.user.globalName || member.user.username;
      const data = await callApi({ user_id: member.id, name, source: 'voice', xp: 10 });
      if (data && data.ok && data.leveled_up && generalChannel) {
        generalChannel.send(`🎉 <@${member.id}> đã lên **Lv.${data.level}**!`).catch(() => {});
      }
    });
  });
}, 5 * 60 * 1000);

client.once('ready', async () => {
  console.log(`Bot EXP đã sẵn sàng: ${client.user.tag}`);
  const guild = client.guilds.cache.get(GUILD_ID);
  if (guild) {
    const members = await guild.members.fetch().catch(() => null);
    if (members) {
      await callApi({ action: 'sync', active_ids: Array.from(members.keys()) });
    }
  }
});

client.login(BOT_TOKEN);

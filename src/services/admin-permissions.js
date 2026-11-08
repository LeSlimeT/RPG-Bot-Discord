import { PermissionFlagsBits } from "discord.js";
import { prisma } from "./database.js";

const hierarchy = { NONE: 0, MODERATOR: 1, RPG_ADMIN: 2, PRINCIPAL_ADMIN: 3 };

export async function getAdminLevel(member, guildId) {
  if (!member || !guildId) return "NONE";

  // Discord's server owner and Administrator permission are always trusted principals.
  if (member.guild?.ownerId === member.id ||
      member.permissions?.has(PermissionFlagsBits.Administrator)) {
    return "PRINCIPAL_ADMIN";
  }

  const configured = await prisma.adminRoleAssignment.findMany({
    where: { guildId },
    select: { discordRoleId: true, level: true }
  });

  let result = "NONE";
  for (const assignment of configured) {
    if (member.roles?.cache?.has(assignment.discordRoleId) &&
        hierarchy[assignment.level] > hierarchy[result]) {
      result = assignment.level;
    }
  }
  return result;
}

export function hasAdminLevel(actual, required) {
  return (hierarchy[actual] ?? 0) >= (hierarchy[required] ?? Infinity);
}

const LEVEL_NAMES = { MODERATOR: "Modérateur", RPG_ADMIN: "Administrateur RPG", PRINCIPAL_ADMIN: "Administrateur principal" };

// Shared start of every admin command: server only, ephemeral reply, permission check. Returns false when it already answered.
export async function adminPrelude(interaction, required = "RPG_ADMIN") {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "Cette commande doit être utilisée sur un serveur.", flags: 64 });
    return false;
  }
  await interaction.deferReply({ flags: 64 });
  if (!hasAdminLevel(await getAdminLevel(interaction.member, interaction.guildId), required)) {
    await interaction.editReply({ content: `Accès refusé : ${LEVEL_NAMES[required]} requis.` });
    return false;
  }
  return true;
}

export const isAdmin = async (interaction) => interaction.inGuild() && hasAdminLevel(await getAdminLevel(interaction.member, interaction.guildId), "RPG_ADMIN");

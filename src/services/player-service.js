import { prisma } from "./database.js";
import { z } from "zod";
export const characterNameSchema = z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(24, "Le nom ne peut pas dépasser 24 caractères.").regex(/^[\p{L}\p{N} _'-]+$/u, "Le nom contient des caractères non autorisés.");
export const PLAYER_DEFAULTS = Object.freeze({level:1,experience:0,rank:"E",strength:5,agility:5,intelligence:5,vitality:5,perception:5,maxHp:100,currentHp:100,maxMp:50,currentMp:50});
export async function registerPlayer({guild,user,characterName}) {
 if(!guild?.id||!user?.id) throw new TypeError("Guild and Discord user are required.");
 const parsed=characterNameSchema.safeParse(characterName);
 if(!parsed.success) { const invalid=new Error(parsed.error.issues[0]?.message??"Nom invalide."); invalid.code="INVALID_NAME"; throw invalid; }
 await prisma.botGuild.upsert({where:{id:guild.id},create:{id:guild.id,name:guild.name??null},update:{name:guild.name??null}});
 try { return await prisma.player.create({data:{guildId:guild.id,discordUserId:user.id,discordTag:user.tag??user.username??null,characterName:parsed.data}}); }
 catch(error) {
  if(error?.code==="P2002") {
   const existing=await prisma.player.findUnique({where:{guildId_discordUserId:{guildId:guild.id,discordUserId:user.id}}});
   if(existing) { const duplicate=new Error("Tu possèdes déjà un personnage sur ce serveur."); duplicate.code="PLAYER_ALREADY_REGISTERED"; throw duplicate; }
  }
  throw error;
 }
}
export async function getPlayerProfile({guildId,discordUserId}) {
 if(!guildId||!discordUserId) return null;
 return prisma.player.findUnique({where:{guildId_discordUserId:{guildId,discordUserId}}});
}

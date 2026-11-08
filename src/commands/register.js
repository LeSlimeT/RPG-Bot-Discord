import { SlashCommandBuilder,EmbedBuilder, MessageFlags } from "discord.js";
import {registerPlayer} from "../services/player-service.js";
export const data=new SlashCommandBuilder().setName("register").setDescription("Éveille ton personnage et rejoins le SYSTEM.").addStringOption(option=>option.setName("nom").setDescription("Nom de ton personnage (2 à 24 caractères).").setMinLength(2).setMaxLength(24).setRequired(true));
export async function execute(interaction) {
 if(!interaction.inGuild()){await interaction.reply({content:"L'inscription est disponible uniquement sur un serveur.",flags:MessageFlags.Ephemeral});return;}
 await interaction.deferReply({flags:MessageFlags.Ephemeral});
 try {
  const player=await registerPlayer({guild:interaction.guild,user:interaction.user,characterName:interaction.options.getString("nom",true)});
  const embed=new EmbedBuilder().setColor(0x6d5dfc).setTitle("ÉVEIL CONFIRMÉ").setDescription(`Bienvenue, **${player.characterName}**.\nLe SYSTEM a reconnu ton existence.`).addFields({name:"Rang initial",value:"E",inline:true},{name:"Niveau",value:"1",inline:true},{name:"HP",value:"100 / 100",inline:true},{name:"MP",value:"50 / 50",inline:true}).setFooter({text:"Ta véritable progression commence maintenant."});
  await interaction.editReply({embeds:[embed]});
 } catch(error) {
  if(error?.code==="PLAYER_ALREADY_REGISTERED"){await interaction.editReply({content:"Tu possèdes déjà un personnage sur ce serveur. Utilise `/profile`."});return;}
  if(error?.code==="INVALID_NAME"){await interaction.editReply({content:error.message});return;}
  throw error;
 }
}

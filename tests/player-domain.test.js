import test from "node:test";
import assert from "node:assert/strict";
import {characterNameSchema,PLAYER_DEFAULTS} from "../src/services/player-service.js";
test("character names accept French letters and trim whitespace",()=>{assert.equal(characterNameSchema.parse("  Éclaireur  "),"Éclaireur");assert.equal(characterNameSchema.parse("Jean-Luc 2"),"Jean-Luc 2");});
test("character names reject short, long and unsafe values",()=>{assert.equal(characterNameSchema.safeParse("A").success,false);assert.equal(characterNameSchema.safeParse("x".repeat(25)).success,false);assert.equal(characterNameSchema.safeParse("name; DROP TABLE").success,false);});
test("new player defaults match Phase 2 design",()=>{assert.deepEqual(PLAYER_DEFAULTS,{level:1,experience:0,rank:"E",strength:5,agility:5,intelligence:5,vitality:5,perception:5,maxHp:100,currentHp:100,maxMp:50,currentMp:50});});
test("registerPlayer rejects an invalid name with a typed error before touching the database",async()=>{const {registerPlayer}=await import("../src/services/player-service.js");await assert.rejects(registerPlayer({guild:{id:"1"},user:{id:"2"},characterName:"x; DROP"}),{code:"INVALID_NAME"});});

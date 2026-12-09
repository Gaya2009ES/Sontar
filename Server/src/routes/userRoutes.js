import express from "express";
import { createUser, deleteUser, updateUser, login, getContact, checkUser, getId, savePublicKey, getPublicKey } from "../controllers/user.controller.js";
import validateToken from "../middlewares/tokenValidator.js";

const router = express.Router();

router.post("/login", login);
router.post("/register", createUser);
router.get("/getid/:user_name_req", getId);
router.post("/public-key", validateToken, savePublicKey);
router.get("/public-key/:user_id_req", getPublicKey);
router.get("/user/:user_id_req", validateToken, getContact);
router.put("/user/", validateToken, updateUser);
router.delete("/user/", validateToken, deleteUser);
router.get("/checkuser/:user_name_req", checkUser);

export default router;

import { Request, Response } from "express";
import { getConnection, getManager } from "typeorm";
import { User } from "../entity/user.entity";
import { RegisterValidation, updateInfoValidation, updatePasswordValidation } from "../validation/user.validation";
import bcryptjs from 'bcryptjs';
import { sign } from "jsonwebtoken";
import { Role } from "../entity/role.entity";
import { role } from "../constant/constant";
import { sendMail } from "./emailController";
import { env } from "../../env";
import { ProfessionalExperience } from "../entity/professionalExperience.entity";
import { Formation } from "../entity/formation.entity";
import { createLogger, transports } from 'winston';
const logger = createLogger({
    transports: [
      new transports.Console(),
    ],
  });
  const moment = require('moment');
  export const Register = async (req: Request, res: Response) => {
    const { email, confirmPassword, password, phoneNumber, firstName, lastName, birthDate, address } = req.body;
     // Formatage de la date
     const formattedDate = moment(birthDate).format('YYYY-MM-DD HH:mm:ss');
    const type = req.body.userType || role.MEMBER_FREE;
    const { error } = RegisterValidation.validate({
        email: email,
        password: password,
        passwordConf: confirmPassword
    });
    if (error) {
        return res.status(400).redirect('/inscription?alert=danger');
    }
    let username = email.split('@')[0];
    const repository = getManager().getRepository(User);
    const roleRepository = getManager().getRepository(Role);
    const userType = await roleRepository.findOne({ where: { name: type?.toString() } });
    const user = await repository.findOne({ where: { email: email } });
    if (!userType) {
        return res.status(400).redirect('/inscription?alert=danger');
    }
    if (user) {
        return res.status(400).redirect('/inscription?alert=danger');
    }
    const memberType = userType.name === role.MEMBER_MONTHLY ? "Trimestriel" : userType.name === role.MEMBER_VIP ? "VIP" : "Annuel";
    const message = `L'utilisateur ${firstName} ${lastName}, avec l'email ${email} et le numéro: ${phoneNumber}, vient de créer un compte avec un abonnement <b>${memberType}</b>`;
    try {
        let hashedPassword = await bcryptjs.hash(password, 10);
        const result = await repository.save({
            email: email,
            username: username,
            IsConfirmed: false,
            password: hashedPassword,
            role: userType,
            phoneNumber: phoneNumber,
            firstName: firstName,
            lastName: lastName,
            birthDate: birthDate,
            address: address
        });
        const { password: hashedPwd, ...userData } = result;
        await sendMail(env.contact, message, "New account", "");
        return res.redirect('/inscriptionstep2');
    } catch (err) {
        console.error(err);
        return res.status(500).send("Une erreur est survenue lors de la création du compte.");
    }
};
export const Login = async (req: Request, res: Response) => {
    const email: string = req.body.email;
    const password: string = req.body.password;
    const repository = getManager().getRepository(User);
    await repository.findOne({ where: { email: email }, relations: ['role'] }).then(async (result) => {
        if (!result) {
            logger.error('Les informations que vous avez fournies sont incorrectes');
            return res.redirect('/login-register?alert=danger&message=Les%20informations%20que%20vous%20avez%20fournies%20sont%20incorrectes');
        }
        if (!await bcryptjs.compare(password, result.password)) {
            logger.error('Les informations que vous avez fournies sont incorrectes, veuillez réessayer');
            return res.redirect('/login-register?alert=danger&message=Les%20informations%20que%20vous%20avez%20fournies%20sont%20incorrectes,%20veuillez%20réessayer');
        }
        if (!result.IsConfirmed) {
            logger.error("Votre compte n'est pas encore activé, veuillez nous contacter pour plus d'informations");
            return res.redirect('/login-register?alert=warning&message=Votre%20compte%20n\'est%20pas%20encore%20activé,%20veuillez%20nous%20contacter%20pour%20plus%20d\'informations');
        }
        const payload = {
            id: result.id,
            email: result.email,
            role: result?.role?.name
        };
        const token = sign(payload, process.env.SECRETE_TOKEN!);
        res.cookie('jwt', token, {
            httpOnly: true,
            maxAge: 24 * 26 * 60 * 1000 // 1 day
        });
        req.session['uId'] = payload;
        if (result.role.name === role.MEMBER_VIP) {
            return res.redirect('/compte-annuel-vip');
        } else {
            return res.redirect('/compte-annuel');
        }
    }).catch((err) => {
        logger.error(err);
        return res.status(500).send(err);
    });
};

export const authenticatedUser = async (req: Request, res: Response) => {
    try {
        const repository = getManager().getRepository(User);
        await repository.findOne({ where: { id: req.session['uId'].id }, relations: ["role"] })
            .then(async (result) => {
                if (!result) {
                    return res.status(401).send({
                        message: "an error occured"
                    })
                }
                const { password, ...user } = result;
                return res.render('pages/userprofile', {
                    user,
                    page_name: "liste4",
                    title: 'A propos de moi',
                })
            })
            .catch(async (err) => {
                return res.status(500).send(err);
            });
    } catch (error) {
        return res.status(401).send({
            message: "unauthenticated",
            error
        })
    }
};
export const updateUserview = async (req: Request, res: Response) => {
    try {
        const repository = getManager().getRepository(User);
        await repository.findOne({ where: { id: req.session['uId'].id }, relations: ["role"] })
            .then(async (result) => {
                if (!result) {
                    return res.status(401).send({
                        message: "an error occured"
                    })
                }
                const { password, ...user } = result;
                return res.render('pages/updateuser', {
                    user,
                    page_name: "liste4",
                    title: 'A propos de moi',
                })
            })
            .catch(async (err) => {
                return res.status(500).send(err);
            });
    } catch (error) {
        return res.status(401).send({
            message: "unauthenticated",
            error
        })
    }
};
export const UpdateInfo = async (req: Request, res: Response) => {
    const id = req.session['uId'].id;
    const { email, username } = req.body;
    const { error } = updateInfoValidation.validate({
        username: username,
        email: email
    });
    if (error) {
        return res.status(400).send(error.details)
    }
    const repository = getManager().getRepository(User);
    repository.update({ id: id }, {
        email: email,
        username: username
    }).then((result) => {
        return res.status(200).send({
            message: 'Info updated',
            result
        });
    }).catch((err) => {
        return res.status(500).send(err);
    });
}
export const UpdatePassword = async (req: Request, res: Response) => {
    const id = req.session['uId'].id;
    let user;
    const { oldPass, newpass, passwordConf } = req.body;
    const { error } = updatePasswordValidation.validate({
        newpass: newpass,
        passwordConf: passwordConf
    });
    if (error) {
        return res.status(400).send(error.details)
    }
    const repository = getManager().getRepository(User);
    try {
        user = await repository.findOneBy({ id: id });
    } catch (err) {
        return res.send(err)
    }
    if (!user) {
        return res.status(401).send({
            message: "an error occured"
        })
    }
    if (!await bcryptjs.compare(user.password, oldPass)) {
        // throw new Error("passwordError");
        return res.status(500).send({
            message: "Password incorrect"
        })
    }
    await repository.update({ id: id }, {
        password: await bcryptjs.hash(newpass, 10)
    }).then((result) => {
        return res.status(200).send({
            message: 'Info updated',
            result
        });
    }).catch((err) => {
        return res.status(500).send(err);
    });
}
export const Logout = (req: Request, res: Response) => {
    req.session.destroy((err) => {
      if (err) {
        console.log(err);
        return res.status(500).send(err);
      }
      res.clearCookie('jwt');
      console.log('Déconnecté');
      // Ajouter les en-têtes de cache pour empêcher la mise en cache de la page d'accueil
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.set('Expires', '0');
      res.set('Pragma', 'no-cache');
      return res.redirect('/login-register');
    });
  };
  export const saveProfessionalExperience = async (req: Request, res: Response) => {
    try {
        const {
            userId,
            titrepost1,
            debutpost1,
            finpost1,
            'en-cours-post1': enCoursPost1,
            descriptionpost1,
            titrepost2,
            debutpost2,
            finpost2,
            'en-cours-post2': enCoursPost2,
            descriptionpost2,
        } = req.body;
        // Créez une instance de ProfessionalExperience et associez-la à l'utilisateur en utilisant userId
        const experience1 = new ProfessionalExperience();
        experience1.user = userId; // Assurez-vous que userId est le bon identifiant dans votre objet ProfessionalExperience
        experience1.title = titrepost1;
        experience1.description = descriptionpost1;
        experience1.startDate = debutpost1;
        experience1.endDate = finpost1;
        experience1.currentlyHeld = enCoursPost1 === 'on';
        const experience2 = new ProfessionalExperience();
        experience2.user = userId; // Assurez-vous que userId est le bon identifiant dans votre objet ProfessionalExperience
        experience2.title = titrepost2;
        experience2.description = descriptionpost2;
        experience2.startDate = debutpost2;
        experience2.endDate = finpost2;
        experience2.currentlyHeld = enCoursPost2 === 'on';
        const connection = getConnection();
        const experienceRepository = connection.getRepository(ProfessionalExperience);
        await experienceRepository.save([experience1, experience2]);
        res.redirect('/inscriptionstep3');
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "An error occurred while saving professional experiences." });
    }
};
export const saveFormation = async (req: Request, res: Response) => {
    try {
      const { diplome, etablissement, filiere, formation1, etablissement1, date1, formation2, etablissement2, date2 } = req.body;
  
      const formation1Model = new Formation();
      formation1Model.title = formation1;
      formation1Model.institution = etablissement1;
      formation1Model.date = date1;
  
      const formation2Model = new Formation();
      formation2Model.title = formation2;
      formation2Model.institution = etablissement2;
      formation2Model.date = date2;
  
      const connection = getConnection(); // Assurez-vous que getConnection() est correctement configuré pour établir une connexion à votre base de données
      const formationRepository = connection.getRepository(Formation);
      await formationRepository.save([formation1Model, formation2Model]);
  
    //   res.redirect('/login-register');
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Une erreur s'est produite lors de l'enregistrement des formations." });
    }
  };
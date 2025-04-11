import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { User } from "./user.entity";

@Entity()
export class ProfessionalExperience {
    @PrimaryGeneratedColumn()
    id: number;

    @Column()
    title: string;

    @Column()
    description: string;

    @Column() 
    companyName: string; // Vous avez ajouté une nouvelle colonne pour le nom de l'entreprise

    @Column()
    startDate: Date;

    @Column()
    endDate: Date;

    @Column()
    currentlyHeld: boolean;

    @ManyToOne(() => User, (user) => user.professionalExperiences, {
        onDelete: 'CASCADE',
        orphanedRowAction: 'delete',
    })
    user: User; // Ajout de la relation ManyToOne avec l'utilisateur
}

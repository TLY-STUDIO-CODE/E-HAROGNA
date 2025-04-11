import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class Postule {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: "text" }) // Utilisation du type "text" pour stocker des données binaires
    cv: Buffer;

    @Column()
    mail: string;

    @Column()
    description: string;
}
